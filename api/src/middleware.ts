/**
 * Gemeinsame Middleware und Antwort-Helfer:
 * - CORS (Allow-List, Requests ohne Origin erlaubt)
 * - Body-Groessenlimit + JSON-Parsing (256 KB Standard, 8 MB nur fuer Avatar-Routen)
 * - Authentifizierung (JWT + Revocation + Sperrpruefung)
 * - Moderator-Pruefung (ADMIN_USER_IDS, 404 statt 403 fuer Unberechtigte)
 * - enrichUserProgress / enrichOwnProfile (einzige Stelle fuer Nutzer-Antworten)
 */

import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, DbUser, Env } from "./types";
import { isTokenRevoked, verifyToken } from "./auth/jwt";
import { getUserById } from "./db/users";
import { getUserProgress } from "./db/stats";
import { AVATAR_MAX_BYTES, DEFAULT_MAX_BODY_BYTES } from "./validation";

export const DEFAULT_ALLOWED_ORIGINS = [
  "https://webapp.trinkduell.com",
  "https://cloud.trinkduell.com",
  "http://localhost:8081",
  "http://localhost:19006",
];

function getAllowedOrigins(env: Env): Set<string> {
  const raw = env.ALLOWED_ORIGINS;
  const list = raw
    ? raw.split(",").map((o) => o.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS;
  return new Set(list);
}

export function getAdminUserIds(env: Env): Set<string> {
  return new Set(
    (env.ADMIN_USER_IDS || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
  );
}

export function isModerator(env: Env, userId: string): boolean {
  return getAdminUserIds(env).has(userId);
}

/**
 * Die einzige Stelle, an der ein Nutzerdatensatz zur API-Antwort wird.
 * Secure by default: `email` nur bei explizitem `includeEmail: true`
 * (ausschliesslich fuer das eigene Profil). `password` und `sessionValidAfter`
 * verlassen das Backend nie.
 */
export function enrichUserProgress(
  user: DbUser,
  options: { includeEmail?: boolean } = {}
): Record<string, unknown> {
  const { includeEmail = false } = options;
  const { password: _pw, sessionValidAfter: _sva, email, ...sanitizedUser } = user;
  const progress = getUserProgress(user.points, user.level);
  return {
    ...sanitizedUser,
    ...(includeEmail ? { email } : {}),
    currentLevel: progress.currentLevel,
    xpForNextLevel: progress.xpForNextLevel,
    xpProgressInCurrentLevel: progress.xpProgressInCurrentLevel,
    isLevelLocked: progress.isLocked,
  };
}

export function enrichOwnProfile(env: Env, user: DbUser): Record<string, unknown> {
  return {
    ...enrichUserProgress(user, { includeEmail: true }),
    isModerator: isModerator(env, user.id),
  };
}

/**
 * CORS-Middleware. Fremde Origins erhalten sofort 403 JSON (identisch zum
 * bisherigen Verhalten in tests/validation.test.js). Requests ohne Origin
 * (native App, curl, Healthcheck) sind erlaubt.
 */
export const corsMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const origin = c.req.header("origin");
  if (origin) {
    const allowed = getAllowedOrigins(c.env);
    if (!allowed.has(origin)) {
      return c.json({ error: "Zugriff von dieser Herkunft ist nicht erlaubt." }, 403);
    }
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
    c.header("Access-Control-Allow-Methods", "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS");
    const reqHeaders = c.req.header("access-control-request-headers");
    c.header(
      "Access-Control-Allow-Headers",
      reqHeaders || "Content-Type, Authorization, If-None-Match"
    );
    c.header("Access-Control-Expose-Headers", "ETag, Retry-After");
    if (c.req.method === "OPTIONS") {
      return c.body(null, 204);
    }
  }
  await next();
};

/**
 * Globale Flutbremse (3000/min pro IP) ueber Cloudflare Rate-Limiting-Binding
 * (0 D1-Writes).
 */
export const globalRateLimitMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.env.LIMIT_GLOBAL && c.env.ENVIRONMENT !== "test") {
    try {
      const ip = c.req.header("cf-connecting-ip") || "unknown";
      const { success } = await c.env.LIMIT_GLOBAL.limit({ key: `global:${ip}` });
      if (!success) {
        c.header("Retry-After", "60");
        return c.json(
          { error: "Zu viele Versuche. Bitte warte einen Moment und probiere es dann erneut." },
          429
        );
      }
    } catch {
      // Zaehler gestoert: lieber durchlassen als alle Nutzer aussperren.
    }
  }
  await next();
};

function maxBodyBytesForRequest(method: string, pathname: string): number {
  if (
    (method === "POST" && /^\/api\/users\/[^/]+\/avatar$/.test(pathname)) ||
    (method === "PUT" && /^\/api\/users\/[^/]+$/.test(pathname))
  ) {
    return AVATAR_MAX_BYTES;
  }
  return DEFAULT_MAX_BODY_BYTES;
}

/**
 * Prueft Body-Groesse vor dem Parsen (256 KB global, 8 MB nur fuer die beiden
 * Avatar-Routen) und parst JSON einmalig in `c.set("jsonBody", ...)`.
 * Signierte Bild-Uploads (`PUT /api/uploads/put/...`) und Multipart-Avatare
 * bleiben unberuehrt, damit ihre Routen den rohen Stream / FormData lesen.
 */
export const jsonBodyMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const method = c.req.method;
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    await next();
    return;
  }

  const pathname = new URL(c.req.url).pathname;
  // Signierter R2-Upload prueft Content-Length und Bytes selbst.
  if (pathname.startsWith("/api/uploads/put/")) {
    await next();
    return;
  }

  const contentType = (c.req.header("content-type") || "").toLowerCase();
  // Multipart-Avatar-Upload liest FormData direkt in der Route.
  if (contentType.includes("multipart/form-data")) {
    const contentLength = Number(c.req.header("content-length") || "0");
    if (contentLength > AVATAR_MAX_BYTES + 64 * 1024) {
      return c.json({ error: "Die gesendeten Daten sind zu groß." }, 413);
    }
    await next();
    return;
  }

  const limit = maxBodyBytesForRequest(method, pathname);
  const declaredLength = Number(c.req.header("content-length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    return c.json({ error: "Die gesendeten Daten sind zu groß." }, 413);
  }

  // Nur JSON parsen (oder leerer Body bei POST/DELETE ohne Body).
  if (contentType.includes("application/json") || contentType.includes("+json")) {
    const rawBuffer = await c.req.arrayBuffer();
    if (rawBuffer.byteLength > limit) {
      return c.json({ error: "Die gesendeten Daten sind zu groß." }, 413);
    }
    if (rawBuffer.byteLength === 0) {
      c.set("jsonBody", {});
    } else {
      const text = new TextDecoder().decode(rawBuffer);
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          c.set("jsonBody", parsed as Record<string, unknown>);
        } else {
          c.set("jsonBody", {});
        }
      } catch {
        return c.json({ error: "Ungültiges JSON im Request-Body." }, 400);
      }
    }
  } else {
    c.set("jsonBody", {});
  }

  await next();
};

export function getJsonBody(c: Context<AppEnv>): Record<string, unknown> {
  return c.get("jsonBody") || {};
}

export const authenticate: MiddlewareHandler<AppEnv> = async (c, next) => {
  const authHeader = c.req.header("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return c.json({ error: "Nicht autorisiert. Token fehlt." }, 401);
  }

  const token = authHeader.substring(7);
  let payload;
  try {
    payload = await verifyToken(token, c.env);
  } catch (err) {
    if (err instanceof Error && err.message === "JWT_SECRET_INVALID") {
      console.error("[TrinkDuell] FATAL: JWT_SECRET fehlt oder ist kuerzer als 32 Zeichen.");
      return c.json(
        { error: "Auf dem Server ist ein Fehler aufgetreten. Bitte versuche es später erneut." },
        500
      );
    }
    return c.json({ error: "Ungültiges oder abgelaufenes Token." }, 401);
  }

  if (!payload) {
    return c.json({ error: "Ungültiges oder abgelaufenes Token." }, 401);
  }

  const user = await getUserById(c.env.DB, payload.sub);
  if (!user) {
    return c.json({ error: "Benutzer nicht gefunden." }, 401);
  }

  if (isTokenRevoked(payload, user)) {
    return c.json({ error: "Sitzung abgelaufen. Bitte melde dich neu an." }, 401);
  }

  if (user.banned) {
    return c.json({ error: "Dein Account wurde gesperrt." }, 403);
  }

  c.set("user", user);
  c.set("userId", user.id);
  c.set("token", token);
  await next();
};

export async function optionalAuthenticate(c: Context<AppEnv>): Promise<string | null> {
  const authHeader = c.req.header("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.substring(7);
  try {
    const payload = await verifyToken(token, c.env);
    return payload ? payload.sub : null;
  } catch {
    return null;
  }
}

export const requireModerator: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!isModerator(c.env, c.get("userId"))) {
    // Bewusst 404 statt 403: dass es eine Moderationsansicht gibt, muss ein
    // normaler Nutzer nicht erfahren.
    return c.json({ error: "Nicht gefunden." }, 404);
  }
  await next();
};
