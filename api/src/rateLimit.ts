/**
 * Verteiltes Rate Limiting in D1 (`rate_hits`) fuer sicherheitsrelevante
 * Endpunkte — pro IP und pro Konto mit denselben Schwellen und Fenstern wie
 * bisher in `server/index.js`.
 *
 * Client-IP: `CF-Connecting-IP`. `X-Forwarded-For` wird ausschliesslich bei
 * `ENVIRONMENT=test` ausgewertet (die Testsuite simuliert damit verschiedene
 * Geraete). In Produktion ist `X-Forwarded-For` faelschbar.
 */

import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv } from "./types";

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

export function clientIp(c: Context<AppEnv>): string {
  // Im Testmodus uebersteuert X-Forwarded-For das lokale CF-Connecting-IP
  // (127.0.0.1) von `wrangler dev`, damit Tests verschiedene Geraete simulieren
  // koennen. In Produktion wird ausschliesslich CF-Connecting-IP ausgewertet.
  if (c.env.ENVIRONMENT === "test") {
    const xff = c.req.header("x-forwarded-for");
    if (xff) {
      const first = xff.split(",")[0]?.trim();
      if (first) return first;
    }
  }
  const cfIp = c.req.header("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  return "unknown";
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec?: number;
}

/**
 * Zaehlt genau einen Treffer atomar in D1. Ist das Fenster abgelaufen, wird es
 * in derselben Anweisung neu begonnen.
 */
export async function rateLimitHit(
  db: D1Database,
  key: string,
  max: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const expiresAt = now + windowMs;
  const row = await db
    .prepare(
      `INSERT INTO rate_hits (key, window_start, count, expires_at)
       VALUES (?1, ?2, 1, ?3)
       ON CONFLICT (key) DO UPDATE SET
         window_start = CASE WHEN ?2 - rate_hits.window_start >= ?4 THEN ?2 ELSE rate_hits.window_start END,
         count = CASE WHEN ?2 - rate_hits.window_start >= ?4 THEN 1 ELSE rate_hits.count + 1 END,
         expires_at = CASE WHEN ?2 - rate_hits.window_start >= ?4 THEN ?3 ELSE rate_hits.expires_at END
       RETURNING window_start, count`
    )
    .bind(key, now, expiresAt, windowMs)
    .first<{ window_start: number; count: number }>();

  if (!row) return { allowed: true };
  if (row.count > max) {
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - row.window_start)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
}

/**
 * Nur-Lese-Pruefung (0 Writes), fuer haeufig gepollte Endpunkte wie
 * `GET /api/game-rooms/:code`: normale Treffer erzeugen keinen D1-Write, nur
 * echte Fehlversuche (404) werden ueber `rateLimitHit` gezaehlt.
 */
export async function rateLimitCheckOnly(
  db: D1Database,
  key: string,
  max: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec?: number; hasRow: boolean }> {
  const now = Date.now();
  const row = await db
    .prepare("SELECT window_start, count FROM rate_hits WHERE key = ?1")
    .bind(key)
    .first<{ window_start: number; count: number }>();

  if (!row) return { allowed: true, hasRow: false };
  if (now - row.window_start >= windowMs) {
    return { allowed: true, hasRow: true };
  }
  if (row.count >= max) {
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - row.window_start)) / 1000));
    return { allowed: false, retryAfterSec, hasRow: true };
  }
  return { allowed: true, hasRow: true };
}

export async function clearRateLimit(db: D1Database, key: string): Promise<void> {
  await db.prepare("DELETE FROM rate_hits WHERE key = ?1").bind(key).run();
}

export function rateLimit(options: {
  scope: string;
  ipMax: number;
  accountMax?: number;
  windowMs: number;
  accountKey?: (c: Context<AppEnv>, body: Record<string, unknown>) => string | undefined | null;
}): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const checks: { key: string; max: number }[] = [
      { key: `${options.scope}:ip:${clientIp(c)}`, max: options.ipMax },
    ];

    if (options.accountKey && options.accountMax) {
      const body = c.get("jsonBody") || {};
      const value = options.accountKey(c, body);
      if (value) {
        checks.push({
          key: `${options.scope}:acct:${String(value).trim().toLowerCase()}`,
          max: options.accountMax,
        });
      }
    }

    for (const { key, max } of checks) {
      const result = await rateLimitHit(c.env.DB, key, max, options.windowMs);
      if (!result.allowed) {
        c.header("Retry-After", String(result.retryAfterSec ?? 1));
        return c.json(
          { error: "Zu viele Versuche. Bitte warte einen Moment und probiere es dann erneut." },
          429
        );
      }
    }

    await next();
  };
}
