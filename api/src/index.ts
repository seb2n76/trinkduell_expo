/**
 * Einstiegspunkt des Cloudflare Workers `trinkduell-api`.
 */

import { Hono } from "hono";
import type { AppEnv, Env } from "./types";
import {
  corsMiddleware,
  globalRateLimitMiddleware,
  jsonBodyMiddleware,
} from "./middleware";
import { authRoutes } from "./routes/auth";
import { userRoutes } from "./routes/users";
import { drinkRoutes } from "./routes/drinks";
import { logRoutes } from "./routes/logs";
import { feedRoutes } from "./routes/feed";
import { friendRoutes } from "./routes/friends";
import { groupRoutes } from "./routes/groups";
import { chatRoutes } from "./routes/chat";
import { eventRoutes } from "./routes/events";
import { questRoutes } from "./routes/quests";
import { moderationRoutes } from "./routes/moderation";
import { adminRoutes } from "./routes/admin";
import { uploadRoutes } from "./routes/uploads";
import { gameRoutes } from "./routes/games";
import { handleScheduled } from "./cron";

export { GameRoom } from "./games/GameRoom";

const app = new Hono<AppEnv>();

// Globale Middleware (Reihenfolge: CORS -> Flutbremse -> Body-Groesse/JSON)
app.use("*", corsMiddleware);
app.use("/api/*", globalRateLimitMiddleware);
app.use("/api/*", jsonBodyMiddleware);

// Health-Endpoint (ohne Auth, ohne Interna)
app.get("/api/health", (c) => {
  return c.json({ ok: true });
});

// Fehlerinjektions-Routen — ausschliesslich bei ENVIRONMENT=test UND
// TRINKDUELL_ENABLE_FAULT_ROUTE=1 erreichbar (tests/asyncerrors.test.js).
app.get("/api/__fault/async", async (c) => {
  if (c.env.ENVIRONMENT !== "test" || c.env.TRINKDUELL_ENABLE_FAULT_ROUTE !== "1") {
    return c.json({ error: "Nicht gefunden." }, 404);
  }
  await new Promise((resolve) => setTimeout(resolve, 1));
  throw new Error("Absichtlicher Testfehler: geheimer interner Pfad D:\\\\intern\\\\secret");
});

app.get("/api/__fault/sync", (c) => {
  if (c.env.ENVIRONMENT !== "test" || c.env.TRINKDUELL_ENABLE_FAULT_ROUTE !== "1") {
    return c.json({ error: "Nicht gefunden." }, 404);
  }
  throw new Error("Absichtlicher synchroner Testfehler");
});

app.get("/api/__fault/detached", (c) => {
  if (c.env.ENVIRONMENT !== "test" || c.env.TRINKDUELL_ENABLE_FAULT_ROUTE !== "1") {
    return c.json({ error: "Nicht gefunden." }, 404);
  }
  c.executionCtx.waitUntil(
    Promise.reject(new Error("Absichtlich losgeloeste Ablehnung")).catch((err) => {
      console.error("[TrinkDuell] Unbehandelte Promise-Ablehnung:", err);
    })
  );
  return c.json({ ok: true });
});

// Test-only R2-Inspektion (bei ENVIRONMENT !== "test" immer 404)
app.get("/__test__/r2-head", async (c) => {
  if (c.env.ENVIRONMENT !== "test") {
    return c.json({ error: "Nicht gefunden." }, 404);
  }
  const key = c.req.query("key") || "";
  if (!key || !c.env.UPLOADS) {
    return c.json({ exists: false });
  }
  const obj = await c.env.UPLOADS.head(key);
  return c.json({ exists: Boolean(obj), size: obj?.size ?? 0 });
});

// Fachrouten
app.route("/api/auth", authRoutes);
app.route("/api/users", userRoutes);
app.route("/api/drinks", drinkRoutes);
app.route("/api/logs", logRoutes);
app.route("/api/friends", friendRoutes);
app.route("/api/groups", groupRoutes);
app.route("/api/messages", chatRoutes);
app.route("/api/events", eventRoutes);
app.route("/api/uploads", uploadRoutes);
app.route("/api/admin", adminRoutes);
app.route("/api/game-rooms", gameRoutes);
app.route("/api", feedRoutes);
app.route("/api", questRoutes);
app.route("/api", moderationRoutes);

// Einheitliche 404-JSON-Antwort
app.notFound((c) => {
  return c.json({ error: "Nicht gefunden." }, 404);
});

// Zentrale Fehlerbehandlung — verraet niemals Interna nach aussen
app.onError((err, c) => {
  console.error(`[TrinkDuell] Unbehandelter Fehler bei ${c.req.method} ${c.req.path}:`, err);
  return c.json(
    { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
    500
  );
});

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(handleScheduled(controller, env));
  },
};
