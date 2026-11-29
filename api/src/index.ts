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

// Fachrouten
app.route("/api/auth", authRoutes);
app.route("/api/users", userRoutes);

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
    ctx.waitUntil(
      (async () => {
        const now = Date.now();
        await env.DB.batch([
          env.DB.prepare("DELETE FROM rate_hits WHERE expires_at < ?1").bind(now),
          env.DB.prepare(
            "UPDATE users SET reset_code = NULL, reset_code_expires_at = NULL, reset_code_attempts = 0 WHERE reset_code_expires_at IS NOT NULL AND reset_code_expires_at < ?1"
          ).bind(new Date(now).toISOString()),
        ]);
        console.log(`[Cron] Aufraeumen abgeschlossen (${controller.cron}).`);
      })()
    );
  },
};
