/**
 * Spielraum-Routen (`/api/game-rooms/*`):
 * - Validieren Auth (wo erforderlich) und Rate Limits im Worker.
 * - Leiten Raum-Operationen an das Durable Object `GameRoom` (`idFromName(code)`) weiter.
 * - Liefern ETag + `If-None-Match` -> 304 Not Modified fuer effizientes Polling.
 */

import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "../types";
import { authenticate, getJsonBody, optionalAuthenticate } from "../middleware";
import {
  clearRateLimit,
  clientIp,
  HOUR,
  MINUTE,
  rateLimit,
  rateLimitCheckOnly,
  rateLimitHit,
} from "../rateLimit";
import { randomInt } from "../validation";
import {
  CAMPAIGN_CODE_LENGTH,
  getCampaign,
  listHostCampaigns,
  normalizeCampaignCode,
  updateCampaignResumeMeta,
} from "../db/campaigns";

export const gameRoutes = new Hono<AppEnv>();

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

function roomToken(c: Context<AppEnv>): string | null {
  const body = getJsonBody(c);
  if (typeof body.playerToken === "string" && body.playerToken) return body.playerToken;
  const q = c.req.query("playerToken");
  return q || null;
}

function stubForCode(c: Context<AppEnv>, code: string): DurableObjectStub {
  const normalized = (code || "").trim().toUpperCase();
  return c.env.GAME_ROOMS.get(c.env.GAME_ROOMS.idFromName(normalized));
}

async function computeWeakEtag(payload: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(payload));
  const bytes = new Uint8Array(digest);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `W/"${btoa(binary)}"`;
}

// Raum erstellen (mit Kollisionspruefung gegen das DO)
gameRoutes.post(
  "/",
  rateLimit({ scope: "roomcreate", ipMax: 30, windowMs: HOUR }),
  async (c) => {
    const body = getJsonBody(c);
    const effectiveHostId = (await optionalAuthenticate(c)) || undefined;
    const gameId = typeof body.gameId === "string" ? body.gameId : undefined;
    const hostName = (typeof body.hostName === "string" ? body.hostName : "Host").slice(0, 32);
    const hostAvatar = typeof body.hostAvatar === "string" ? body.hostAvatar : null;

    for (let attempt = 0; attempt < 8; attempt++) {
      const code = generateRoomCode();
      const stub = stubForCode(c, code);
      const doRes = await stub.fetch("https://game-room/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          gameId,
          hostId: effectiveHostId,
          hostUserId: effectiveHostId || null,
          hostName,
          hostAvatar,
        }),
      });
      if (doRes.status === 409) continue; // Kollision -> neu wuerfeln
      const created = (await doRes.json()) as Record<string, unknown>;
      return c.json({ success: true, ...created }, 201);
    }

    return c.json(
      { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
      500
    );
  }
);

// Statische Kampagnen-Routen MUESSEN vor /:code registriert sein!

// Eigene pausierte/aktive Kampagnen eines eingeloggten Hosts auflisten
gameRoutes.get("/campaigns/mine", authenticate, async (c) => {
  const userId = c.get("userId");
  const campaigns = await listHostCampaigns(c.env.DB, userId);
  return c.json({ success: true, campaigns });
});

// Gespeicherte Kampagne über 6-stelligen Code in einem frischen Live-Raum fortsetzen
gameRoutes.post("/resume-campaign", async (c) => {
  const ip = clientIp(c);
  const limitKey = `campaignresume:ip:${ip}`;
  const check = await rateLimitCheckOnly(c.env.DB, limitKey, 20, 10 * MINUTE);
  if (!check.allowed) {
    c.header("Retry-After", String(check.retryAfterSec ?? 1));
    return c.json(
      { error: "Zu viele Versuche. Bitte warte einen Moment und probiere es dann erneut." },
      429
    );
  }

  const body = getJsonBody(c);
  const rawCode = typeof body.campaignCode === "string" ? body.campaignCode : "";
  const campaignCode = normalizeCampaignCode(rawCode);
  if (campaignCode.length !== CAMPAIGN_CODE_LENGTH) {
    await rateLimitHit(c.env.DB, limitKey, 20, 10 * MINUTE);
    return c.json({ error: "Bitte gib einen gültigen 6-stelligen Kampagnen-Code ein." }, 400);
  }

  const campaign = await getCampaign(c.env.DB, campaignCode);
  if (!campaign || campaign.status === "completed") {
    await rateLimitHit(c.env.DB, limitKey, 20, 10 * MINUTE);
    return c.json(
      { error: "Kampagnen-Code nicht gefunden, abgelaufen oder bereits abgeschlossen." },
      404
    );
  }

  // Sicherheits-Prüfung: gehört die Kampagne einem eingeloggten Host, darf nur
  // genau dieser Host sie fortsetzen (kein Daten-Leak für fremde Nutzer).
  const requesterUserId = await optionalAuthenticate(c);
  if (campaign.hostUserId && requesterUserId !== campaign.hostUserId) {
    await rateLimitHit(c.env.DB, limitKey, 20, 10 * MINUTE);
    return c.json(
      {
        error:
          "Diese Kampagne gehört einem anderen Konto. Bitte melde dich als ursprünglicher Host an.",
      },
      403
    );
  }

  const hostName = (typeof body.hostName === "string" && body.hostName.trim()
    ? body.hostName
    : campaign.hostName || "Host"
  ).slice(0, 32);
  const hostAvatar = typeof body.hostAvatar === "string" ? body.hostAvatar : null;

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateRoomCode();
    const stub = stubForCode(c, code);
    const doRes = await stub.fetch("https://game-room/create-resume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        campaignId: campaign.campaignId,
        gameId: campaign.gameId,
        nextChapter: campaign.currentChapter,
        totalChapters: campaign.totalChapters,
        hostId: requesterUserId || undefined,
        hostUserId: campaign.hostUserId,
        hostName,
        hostAvatar,
        savedSlots: campaign.players,
        carryover: campaign.carryover,
        recapLines: campaign.recap,
      }),
    });
    if (doRes.status === 409) continue;
    if (!doRes.ok) {
      return c.json(
        { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
        500
      );
    }
    const created = (await doRes.json()) as Record<string, unknown>;
    await updateCampaignResumeMeta(c.env.DB, campaign.campaignId, code);
    if (check.hasRow) {
      await clearRateLimit(c.env.DB, limitKey);
    }
    return c.json({ success: true, ...created }, 201);
  }

  return c.json(
    { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
    500
  );
});

// Raum beitreten (Fehlversuche bremsen, Erfolge loeschen das Budget)
gameRoutes.post("/:code/join", async (c) => {
  const ip = clientIp(c);
  const limitKey = `roomjoin:ip:${ip}`;
  const check = await rateLimitCheckOnly(c.env.DB, limitKey, 30, 10 * MINUTE);
  if (!check.allowed) {
    c.header("Retry-After", String(check.retryAfterSec ?? 1));
    return c.json(
      { error: "Zu viele Versuche. Bitte warte einen Moment und probiere es dann erneut." },
      429
    );
  }

  const code = c.req.param("code");
  const body = getJsonBody(c);
  const stub = stubForCode(c, code);

  const doRes = await stub.fetch("https://game-room/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerToken: roomToken(c),
      playerName: (typeof body.playerName === "string" ? body.playerName : "Mitspieler").slice(0, 32),
      playerAvatar: typeof body.playerAvatar === "string" ? body.playerAvatar : null,
    }),
  });

  const data = (await doRes.json()) as { error?: string; [k: string]: unknown };
  if (!doRes.ok) {
    await rateLimitHit(c.env.DB, limitKey, 30, 10 * MINUTE);
    if (data.error === "ROOM_NOT_FOUND") {
      return c.json({ error: "Raum wurde nicht gefunden. Bitte Code prüfen." }, 404);
    }
    if (data.error === "GAME_ALREADY_STARTED") {
      return c.json({ error: "Das Spiel in diesem Raum hat bereits begonnen." }, 400);
    }
    if (data.error === "ROOM_FULL") {
      return c.json({ error: "Der Raum ist bereits voll (maximal 16 Spieler)." }, 400);
    }
    return c.json(
      { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
      500
    );
  }

  if (check.hasRow) {
    await clearRateLimit(c.env.DB, limitKey);
  }
  return c.json({ success: true, ...data });
});

// Raum-Status abfragen (Polling mit ETag / 304, 0 D1-Writes bei normalen Treffern)
gameRoutes.get("/:code", async (c) => {
  const ip = clientIp(c);
  const limitKey = `roomlookup:ip:${ip}`;
  const check = await rateLimitCheckOnly(c.env.DB, limitKey, 40, MINUTE);
  if (!check.allowed) {
    c.header("Retry-After", String(check.retryAfterSec ?? 1));
    return c.json(
      { error: "Zu viele Versuche. Bitte warte einen Moment und probiere es dann erneut." },
      429
    );
  }

  const code = c.req.param("code");
  const token = roomToken(c);
  const stub = stubForCode(c, code);
  const qs = token ? `?playerToken=${encodeURIComponent(token)}` : "";
  const doRes = await stub.fetch(`https://game-room/state${qs}`);

  if (doRes.status === 404) {
    await rateLimitHit(c.env.DB, limitKey, 40, MINUTE);
    return c.json({ error: "Raum nicht gefunden oder abgelaufen." }, 404);
  }

  if (check.hasRow) {
    await clearRateLimit(c.env.DB, limitKey);
  }

  const data = (await doRes.json()) as { room: Record<string, unknown> };
  const room = data.room;

  // ETag ueber den Zustand ohne das sekundenwechselnde `serverTime`, damit
  // unveraenderte Polls wirklich mit 304 Not Modified abgekuerzt werden.
  const stableForEtag = JSON.stringify({ success: true, room: { ...room, serverTime: 0 } });
  const etag = await computeWeakEtag(stableForEtag);
  c.header("ETag", etag);
  c.header("Cache-Control", "no-cache");

  if (c.req.header("if-none-match") === etag) {
    return c.body(null, 304);
  }

  return c.json({ success: true, room });
});

// Spiel starten (Host)
gameRoutes.post("/:code/start", async (c) => {
  const code = c.req.param("code");
  const body = getJsonBody(c);
  const stub = stubForCode(c, code);

  const doRes = await stub.fetch("https://game-room/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerToken: roomToken(c),
      gameSetupData: body.gameSetupData,
    }),
  });

  const data = (await doRes.json()) as {
    error?: string;
    room?: unknown;
    roomClosed?: boolean;
    campaignId?: string;
  };
  if (!doRes.ok) {
    if (data.error === "ROOM_NOT_FOUND") return c.json({ error: "Raum nicht gefunden." }, 404);
    if (data.error === "NOT_HOST") return c.json({ error: "Nur der Host kann das Spiel starten." }, 403);
    if (data.error === "NOT_ENOUGH_PLAYERS") {
      return c.json({ error: "Es werden mehr Spieler für dieses Spiel benötigt." }, 400);
    }
    if (data.error === "TOO_MANY_PLAYERS") {
      return c.json({ error: "Für dieses Spiel sind zu viele Spieler in der Lobby." }, 400);
    }
    if (doRes.status >= 400 && doRes.status < 500) {
      return c.json({ error: "Spiel konnte mit diesen Einstellungen nicht gestartet werden." }, doRes.status as 400);
    }
    return c.json(
      { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
      500
    );
  }

  return c.json({
    success: true,
    ...(data.room ? { room: data.room } : {}),
    ...(data.roomClosed ? { roomClosed: true, campaignId: data.campaignId } : {}),
  });
});

// Aktion / Entscheidung / Vote einreichen
gameRoutes.post("/:code/action", async (c) => {
  const code = c.req.param("code");
  const body = getJsonBody(c);
  const stub = stubForCode(c, code);

  const doRes = await stub.fetch("https://game-room/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerToken: roomToken(c),
      actionType: body.actionType,
      payload: body.payload,
    }),
  });

  const data = (await doRes.json()) as {
    error?: string;
    room?: unknown;
    roomClosed?: boolean;
    campaignId?: string;
  };
  if (!doRes.ok) {
    switch (data.error) {
      case "ROOM_NOT_FOUND":
        return c.json({ error: "Raum nicht gefunden." }, 404);
      case "PLAYER_NOT_IN_ROOM":
        return c.json({ error: "Kein gültiger Spieler-Nachweis für diesen Raum." }, 403);
      case "ALREADY_CHOSE":
        return c.json({ error: "In diesem Kapitel hast du schon entschieden." }, 409);
      case "PHASE_CLOSED":
        return c.json({ error: "Diese Phase ist vorbei." }, 409);
      case "UNKNOWN_CHOICE":
      case "NO_PROMPT_IN_CHAPTER":
        return c.json({ error: "Diese Auswahl gibt es im aktuellen Kapitel nicht." }, 400);
      case "TARGET_REQUIRED":
        return c.json({ error: "Für diese Auswahl musst du eine Person bestimmen." }, 400);
      case "NOT_YOUR_SCENE":
        return c.json({ error: "Diese Szene gehört einer anderen Rolle." }, 403);
      case "ELIMINATED":
        return c.json({ error: "Du bist raus — aber du redest und stimmst weiter mit." }, 403);
      case "NO_STORY_FOR_GAME":
        return c.json({ error: "Für dieses Spiel gibt es keine Story-Definition." }, 400);
      case "PAYMENT_REQUIRED":
        return c.json({ error: "Bitte wähle Schluck, Joker oder Alternative." }, 400);
      case "JOKER_NOT_ALLOWED":
        return c.json({ error: "Für diese Aktion ist kein Joker erlaubt." }, 400);
      case "NO_JOKERS_LEFT":
        return c.json({ error: "Du hast keine Joker mehr übrig." }, 400);
      case "NOT_HOOK_TARGET":
        return c.json({ error: "Diese Aufgabe richtet sich nicht an dich." }, 403);
      case "ALREADY_CONFIRMED":
        return c.json({ error: "Du hast diese Aufgabe schon bestätigt." }, 409);
      case "CLUE_NOT_OWNED":
        return c.json({ error: "Diesen Hinweis hast du nicht im Notizbuch." }, 400);
      case "ALREADY_SHARED_THIS_ROUND":
        return c.json({ error: "Du hast in dieser Runde schon einen Hinweis gezeigt." }, 409);
      case "INVALID_TARGET":
        return c.json({ error: "Bitte wähle einen gültigen Mitspieler." }, 400);
      case "NO_SELF_VOTE":
        return c.json({ error: "Du darfst bei der Krönung nicht für dich selbst stimmen." }, 400);
      case "NOT_ENOUGH_INFLUENCE":
        return c.json({ error: "Dafür hast du nicht genug Einfluss." }, 400);
      case "INVALID_INFLUENCE_SPEND":
        return c.json({ error: "Ungültiger Einfluss-Einsatz (erlaubt: 0, 1 oder 2)." }, 400);
      case "PACT_ROUND_CLOSED":
        return c.json({ error: "Pakte können nur in den Verhandlungsrunden geschlossen werden." }, 409);
      case "ALREADY_OFFERED_PACT":
        return c.json({ error: "Du hast in dieser Runde schon einen Pakt angeboten." }, 409);
      case "PACT_LIMIT_REACHED":
        return c.json({ error: "Pakt-Limit erreicht (max. 2 aktive Pakte / 1 Thron-Bündnis)." }, 409);
      case "PACT_NOT_FOUND":
        return c.json({ error: "Dieser Pakt ist nicht mehr verfügbar." }, 400);
      case "GAME_OVER":
        return c.json({ error: "Die Runde ist bereits beendet." }, 409);
      case "NOT_HOST":
        return c.json({ error: "Nur die Spielleitung darf diese Einstellung ändern." }, 403);
      case "INVALID_CATEGORY":
        return c.json({ error: "Kategorie muss 2 bis 30 Zeichen lang sein." }, 400);
      case "CATEGORY_BLOCKED":
        return c.json({ error: "Diese Kategorie verstößt gegen unsere Inhaltsregeln." }, 400);
      case "INVALID_CATEGORIES_COUNT":
        return c.json({ error: "Bitte wähle 4 bis 8 Kategorien aus." }, 400);
      case "INVALID_ROUNDS":
        return c.json({ error: "Erlaubt sind 3 bis 10 Runden." }, 400);
      case "INVALID_ROUND_SECONDS":
        return c.json({ error: "Zeitlimit muss 60, 90 oder 120 Sekunden sein." }, 400);
      case "INVALID_REVIEW_SECONDS":
        return c.json({ error: "Prüfzeit muss 30, 45, 60 oder 90 Sekunden sein." }, 400);
      case "TOO_FEW_LETTERS":
        return c.json({ error: "Zu viele Buchstaben ausgeschlossen — es fehlen Buchstaben für alle Runden." }, 400);
      case "CATEGORY_ALREADY_ACTIVE":
        return c.json({ error: "Diese Kategorie ist bereits ausgewählt." }, 409);
      case "SUGGESTION_EXISTS":
        return c.json({ error: "Dieser Vorschlag steht bereits auf der Liste." }, 409);
      case "SUGGESTION_LIMIT":
        return c.json({ error: "Maximal 16 Vorschläge pro Lobby möglich." }, 409);
      case "SUGGESTION_NOT_FOUND":
        return c.json({ error: "Dieser Vorschlag ist nicht mehr vorhanden." }, 400);
      case "INVALID_ANSWERS":
        return c.json({ error: "Ungültige Antworten." }, 400);
      case "INCOMPLETE_ANSWERS":
        return c.json({ error: "Für „Stopp!“ müssen erst alle Kategorien ausgefüllt sein." }, 400);
      case "ALREADY_STOPPED":
        return c.json({ error: "Jemand hat bereits „Stopp!“ gedrückt — Nachlauf läuft." }, 409);
      case "CANNOT_VOTE_OWN":
        return c.json({ error: "Du kannst deine eigene Antwort nicht bewerten." }, 400);
      case "ENTRY_AUTO_INVALID":
        return c.json({ error: "Diese Antwort ist automatisch ungültig und braucht keine Stimme." }, 400);
      case "INVALID_SLOT":
        return c.json({ error: "Ungültiger Spieler-Platz für die Fortsetzung." }, 400);
      case "CAMPAIGN_SAVE_FAILED":
        return c.json(
          {
            error:
              "Der Kampagnen-Stand konnte nicht gespeichert werden. Der Raum bleibt offen – bitte versuch es gleich noch einmal.",
          },
          503
        );
      case "UNKNOWN_ACTION":
        return c.json({ error: "Diese Aktion gibt es in diesem Spiel nicht." }, 400);
      default:
        // Ein vom Raum abgelehnter Request (4xx) bleibt ein Client-Fehler,
        // auch wenn sein Code hier (noch) keinen eigenen Text hat.
        if (doRes.status >= 400 && doRes.status < 500) {
          return c.json(
            { error: "Diese Aktion ist gerade nicht möglich." },
            doRes.status as 400 | 403 | 404 | 409
          );
        }
        return c.json(
          { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
          500
        );
    }
  }

  return c.json({
    success: true,
    ...(data.room ? { room: data.room } : {}),
    ...(data.roomClosed ? { roomClosed: true, campaignId: data.campaignId } : {}),
  });
});

// Naechstes Kapitel / Phase ueberspringen (Host)
gameRoutes.post("/:code/next", async (c) => {
  const code = c.req.param("code");
  const body = getJsonBody(c);
  const stub = stubForCode(c, code);

  const doRes = await stub.fetch("https://game-room/next", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerToken: roomToken(c),
      nextStatus: body.nextStatus,
      nextChapterData: body.nextChapterData,
      outcomeSummary: body.outcomeSummary,
      expectedRevision:
        typeof body.expectedRevision === "number" ? body.expectedRevision : undefined,
    }),
  });

  const data = (await doRes.json()) as {
    error?: string;
    room?: unknown;
    roomClosed?: boolean;
    campaignId?: string;
  };
  if (!doRes.ok) {
    if (data.error === "ROOM_NOT_FOUND") return c.json({ error: "Raum nicht gefunden." }, 404);
    if (data.error === "NOT_HOST") {
      return c.json({ error: "Nur der Host kann die Story vorantreiben." }, 403);
    }
    return c.json(
      { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
      500
    );
  }

  return c.json({
    success: true,
    ...(data.room ? { room: data.room } : {}),
    ...(data.roomClosed ? { roomClosed: true, campaignId: data.campaignId } : {}),
  });
});

// Spiel-XP nach dem Finale gutschreiben (JWT + Raum-Token, DO schreibt in D1)
gameRoutes.post("/:code/claim", authenticate, async (c) => {
  const code = c.req.param("code");
  const stub = stubForCode(c, code);

  const doRes = await stub.fetch("https://game-room/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerToken: roomToken(c),
      userId: c.get("userId"),
    }),
  });

  const data = (await doRes.json()) as {
    error?: string;
    awarded?: boolean;
    points?: number;
    reason?: string;
  };
  if (!doRes.ok) {
    if (data.error === "ROOM_NOT_FOUND") return c.json({ error: "Raum nicht gefunden." }, 404);
    if (data.error === "PLAYER_NOT_IN_ROOM") {
      return c.json({ error: "Kein gültiger Spieler-Nachweis für diesen Raum." }, 403);
    }
    if (data.error === "GAME_NOT_FINISHED") {
      return c.json({ error: "Das Spiel ist noch nicht beendet." }, 400);
    }
    return c.json(
      { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
      500
    );
  }

  return c.json({
    success: true,
    awarded: data.awarded,
    points: data.points,
    reason: data.reason,
  });
});

// Raum verlassen
gameRoutes.post("/:code/leave", async (c) => {
  const code = c.req.param("code");
  const stub = stubForCode(c, code);

  const doRes = await stub.fetch("https://game-room/leave", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerToken: roomToken(c) }),
  });

  const result = (await doRes.json()) as Record<string, unknown>;
  return c.json({ success: true, ...result });
});
