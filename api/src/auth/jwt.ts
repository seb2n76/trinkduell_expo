/**
 * JWT (HS256) ueber WebCrypto — gleiche Claims (`sub`, `iat`, `exp`) und
 * gleiche Laufzeit (30 Tage) wie das bisherige `jsonwebtoken`.
 *
 * Kein eingebauter Entwicklungs-Schluessel: der Worker verweigert jede
 * Authentifizierung, solange `JWT_SECRET` fehlt oder unter 32 Zeichen hat.
 */

import type { DbUser, Env } from "../types";

export const MIN_JWT_SECRET_LENGTH = 32;
export const JWT_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 Tage

export interface JwtPayload {
  sub: string;
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlEncodeJson(obj: unknown): string {
  return base64UrlEncodeBytes(encoder.encode(JSON.stringify(obj)));
}

function base64UrlDecodeBytes(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function getValidatedJwtSecret(env: Env): string {
  const secret = env.JWT_SECRET;
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error("JWT_SECRET_INVALID");
  }
  return secret;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signToken(userId: string, env: Env): Promise<string> {
  const secret = getValidatedJwtSecret(env);
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncodeJson({ alg: "HS256", typ: "JWT" });
  const payload = base64UrlEncodeJson({
    sub: userId,
    iat: nowSec,
    exp: nowSec + JWT_TTL_SECONDS,
  });
  const signingInput = `${header}.${payload}`;
  const key = await importHmacKey(secret);
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput))
  );
  return `${signingInput}.${base64UrlEncodeBytes(signature)}`;
}

export async function verifyToken(token: string, env: Env): Promise<JwtPayload | null> {
  const secret = getValidatedJwtSecret(env);
  if (!token || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const headerBytes = base64UrlDecodeBytes(headerB64);
  const payloadBytes = base64UrlDecodeBytes(payloadB64);
  const sigBytes = base64UrlDecodeBytes(sigB64);
  if (!headerBytes || !payloadBytes || !sigBytes) return null;

  let header: { alg?: string };
  let payload: Partial<JwtPayload>;
  try {
    header = JSON.parse(decoder.decode(headerBytes));
    payload = JSON.parse(decoder.decode(payloadBytes));
  } catch {
    return null;
  }

  if (header.alg !== "HS256") return null;

  const key = await importHmacKey(secret);
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes as BufferSource,
    encoder.encode(`${headerB64}.${payloadB64}`)
  );
  if (!valid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.sub !== "string" || !payload.sub) return null;
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== "number") return null;

  return { sub: payload.sub, iat: payload.iat, exp: payload.exp };
}

/**
 * True, wenn das Token vor dem letzten Passwortwechsel/-reset ausgestellt wurde.
 * `iat` hat Sekundenaufloesung; 1 Sekunde Puffer stellt sicher, dass das vom
 * Passwortwechsel selbst ausgestellte Token nicht am eigenen Stichtag scheitert.
 */
export function isTokenRevoked(payload: JwtPayload, user: Pick<DbUser, "sessionValidAfter">): boolean {
  if (!user.sessionValidAfter) return false;
  if (!payload.iat) return true;
  return payload.iat * 1000 < new Date(user.sessionValidAfter).getTime() - 1000;
}
