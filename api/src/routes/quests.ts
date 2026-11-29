/**
 * Duelle und Gruppen-Quests.
 */

import { Hono } from "hono";
import type { AppEnv, DbDrink, DbDuel, DbGroupQuest, DbLog } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { getBlockedUserIds } from "./users";
import { getGroupIfMember } from "./helpers";
import { sendPushNotification } from "../push";
import { generateUniqueId, LIMITS, validateText } from "../validation";
import { getUsers } from "../db/users";
import { getDrinks } from "../db/drinks";
import { getLogs } from "../db/logs";
import { getGroups } from "../db/social";
import { savePost } from "../db/feed";
import { getDuels, getGroupQuests, saveDuel, saveGroupQuest } from "../db/games";

function calculateDuelPoints(
  userId: string,
  startTime: string | null,
  endTime: string | null,
  logs: DbLog[],
  drinksById: Map<string, DbDrink>
): number {
  if (!startTime || !endTime) return 0;
  const start = new Date(startTime).getTime();
  const end = new Date(endTime).getTime();
  let points = 0;
  for (const log of logs) {
    if (log.userId !== userId) continue;
    const logTime = new Date(log.timestamp).getTime();
    if (logTime >= start && logTime <= end) {
      const drink = drinksById.get(log.drinkId);
      if (drink) {
        const grams = drink.volume * (drink.abv / 100) * 0.789;
        points += 10 + Math.round(grams * 2);
      }
    }
  }
  return points;
}

export const questRoutes = new Hono<AppEnv>();

// Get Duels
questRoutes.get("/duels", authenticate, async (c) => {
  const userId = c.get("userId");
  const [duels, logs, drinks, hidden] = await Promise.all([
    getDuels(c.env.DB),
    getLogs(c.env.DB),
    getDrinks(c.env.DB),
    getBlockedUserIds(c.env.DB, userId),
  ]);

  const drinksById = new Map(drinks.map((d) => [d.id, d]));
  const now = Date.now();

  for (const d of duels) {
    let changed = false;
    if (d.status === "active" && d.endTime) {
      const end = new Date(d.endTime).getTime();
      if (now > end) {
        d.status = "finished";
        changed = true;
      }
    }
    if (d.status === "active" || d.status === "finished") {
      const p1 = calculateDuelPoints(d.creatorId, d.startTime, d.endTime, logs, drinksById);
      const p2 = calculateDuelPoints(d.opponentId, d.startTime, d.endTime, logs, drinksById);
      if (d.creatorPoints !== p1 || d.opponentPoints !== p2) {
        d.creatorPoints = p1;
        d.opponentPoints = p2;
        changed = true;
      }
    }
    if (changed) {
      await saveDuel(c.env.DB, d);
    }
  }

  return c.json(
    duels.filter(
      (d) =>
        (d.creatorId === userId || d.opponentId === userId) &&
        !hidden.has(d.creatorId) &&
        !hidden.has(d.opponentId)
    )
  );
});

// Create Duel
questRoutes.post("/duels", authenticate, async (c) => {
  const userId = c.get("userId");
  const user = c.get("user");
  const body = getJsonBody(c);
  const { opponentId, duration } = body;

  if (typeof opponentId !== "string" || !opponentId || !duration) {
    return c.json({ error: "opponentId und duration fehlen." }, 400);
  }
  if (opponentId === userId) {
    return c.json({ error: "Du kannst dich nicht selbst herausfordern." }, 400);
  }

  const opponents = await getUsers(c.env.DB);
  if (!opponents.some((u) => u.id === opponentId)) {
    return c.json({ error: "Gegner nicht gefunden." }, 404);
  }

  const newDuel: DbDuel = {
    id: generateUniqueId("duel"),
    creatorId: userId,
    opponentId,
    duration: Number.parseInt(String(duration), 10),
    status: "pending",
    startTime: null,
    endTime: null,
    creatorPoints: 0,
    opponentPoints: 0,
  };

  await saveDuel(c.env.DB, newDuel);

  c.executionCtx.waitUntil(
    sendPushNotification(
      c.env,
      opponentId,
      "Duell-Herausforderung! ⚔️",
      `${user.name} hat dich zu einem Duell herausgefordert.`,
      { type: "duel_challenge", duelId: newDuel.id }
    )
  );

  return c.json(newDuel, 201);
});

// Accept Duel
questRoutes.post("/duels/:id/accept", authenticate, async (c) => {
  const duelId = c.req.param("id");
  const userId = c.get("userId");
  const user = c.get("user");

  const duels = await getDuels(c.env.DB);
  const duel = duels.find((d) => d.id === duelId);
  if (!duel) {
    return c.json({ error: "Duell nicht gefunden." }, 404);
  }
  if (duel.opponentId !== userId) {
    return c.json({ error: "Nur der geforderte Gegner kann das Duell annehmen." }, 403);
  }
  if (duel.status !== "pending") {
    return c.json({ error: "Duell ist nicht mehr ausstehend." }, 400);
  }

  const start = new Date();
  const end = new Date(start.getTime() + duel.duration * 60 * 1000);

  duel.status = "active";
  duel.startTime = start.toISOString();
  duel.endTime = end.toISOString();

  await saveDuel(c.env.DB, duel);

  c.executionCtx.waitUntil(
    sendPushNotification(
      c.env,
      duel.creatorId,
      "Duell angenommen! 🍻",
      `${user.name} hat dein Duell angenommen. Los geht's!`,
      { type: "duel_accepted", duelId: duel.id }
    )
  );

  return c.json(duel);
});

// Get Group Quests
questRoutes.get("/quests", authenticate, async (c) => {
  const userId = c.get("userId");
  const [quests, groups, logs, drinks] = await Promise.all([
    getGroupQuests(c.env.DB),
    getGroups(c.env.DB),
    getLogs(c.env.DB),
    getDrinks(c.env.DB),
  ]);

  const drinksById = new Map(drinks.map((d) => [d.id, d]));
  const now = Date.now();

  for (const q of quests) {
    if (q.status !== "active") continue;
    const group = groups.find((g) => g.id === q.groupId);
    if (!group) continue;

    const start = new Date(q.startTime).getTime();
    const end = new Date(q.endTime).getTime();
    const memberSet = new Set(group.memberIds);

    let current = 0;
    for (const log of logs) {
      if (!memberSet.has(log.userId)) continue;
      const logTime = new Date(log.timestamp).getTime();
      if (logTime < start || logTime > end) continue;

      const drink = drinksById.get(log.drinkId);
      if (!drink) continue;

      if (q.type === "drinks") {
        current += 1;
      } else if (q.type === "volume") {
        current += drink.volume / 1000;
      } else if (q.type === "water") {
        if (drink.category === "Alkoholfrei" || drink.name.toLowerCase().includes("wasser")) {
          current += 1;
        }
      }
    }

    const nextValue = Number(current.toFixed(1));
    let nextStatus = q.status;

    if (nextValue >= q.targetValue) {
      nextStatus = "completed";
      const postText = `🏆 GEMEINSAM GEWONNEN! Die Gruppe "${group.name}" hat das Ziel "${q.title}" erreicht! (+50 Punkte für alle)`;
      await savePost(c.env.DB, {
        id: generateUniqueId("post"),
        userId: "system",
        text: postText,
        contextType: "group",
        contextId: q.groupId,
        timestamp: new Date().toISOString(),
        image: null,
      });
    } else if (now > end) {
      nextStatus = "failed";
    }

    // Free-Plan-Writes schonen: nur schreiben, wenn sich Fortschritt oder Status geaendert hat.
    if (nextValue !== q.currentValue || nextStatus !== q.status) {
      q.currentValue = nextValue;
      q.status = nextStatus;
      await saveGroupQuest(c.env.DB, q);
    }
  }

  const myGroupIds = new Set(
    groups.filter((g) => (g.memberIds || []).includes(userId)).map((g) => g.id)
  );
  return c.json(quests.filter((q) => myGroupIds.has(q.groupId)));
});

// Create Group Quest
questRoutes.post("/quests", authenticate, async (c) => {
  const userId = c.get("userId");
  const body = getJsonBody(c);
  const { groupId, type, targetValue, durationHours } = body;

  if (typeof groupId !== "string" || !groupId || !type || !targetValue || !durationHours) {
    return c.json({ error: "Alle Parameter für Gruppen-Quest fehlen." }, 400);
  }

  if (!(await getGroupIfMember(c.env.DB, groupId, userId))) {
    return c.json({ error: "Du bist kein Mitglied dieser Gruppe." }, 403);
  }

  const titleCheck = validateText(body.title, "Quest-Titel", LIMITS.questTitle);
  if (!titleCheck.ok) return c.json({ error: titleCheck.error }, 400);

  if (typeof type !== "string" || !["drinks", "volume", "water"].includes(type)) {
    return c.json({ error: "Unbekannter Quest-Typ." }, 400);
  }

  const target = Number.parseFloat(String(targetValue));
  if (!Number.isFinite(target) || target <= 0 || target > 10000) {
    return c.json({ error: "Zielwert muss zwischen 1 und 10000 liegen." }, 400);
  }

  const hours = Number.parseInt(String(durationHours), 10);
  if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
    return c.json({ error: "Quest-Dauer muss zwischen 1 und 168 Stunden liegen." }, 400);
  }

  const start = new Date();
  const end = new Date(start.getTime() + hours * 60 * 60 * 1000);

  const newQuest: DbGroupQuest = {
    id: generateUniqueId("quest"),
    groupId,
    title: titleCheck.value,
    type,
    targetValue: target,
    currentValue: 0.0,
    status: "active",
    startTime: start.toISOString(),
    endTime: end.toISOString(),
  };

  await saveGroupQuest(c.env.DB, newQuest);
  return c.json(newQuest, 201);
});
