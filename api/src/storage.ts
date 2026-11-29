/**
 * Bild-Uploads ueber R2-Binding (`env.UPLOADS`) mit vom Worker selbst
 * HMAC-SHA256-signierter PUT-URL.
 *
 * Kein `@aws-sdk/*`, keine R2-S3-Zugangsdaten, keine Bucket-CORS-Regel noetig:
 * 1. `POST /api/uploads/presign` prueft Format/Groesse und liefert eine
 *    kurzlebige signierte URL auf diesen Worker (`.../api/uploads/put/<key>?...`)
 *    sowie die oeffentliche CDN-URL (`https://cdn.trinkduell.com/<key>`).
 * 2. `PUT /api/uploads/put/<key>` prueft HMAC-Signatur, Ablaufzeit,
 *    Content-Type, genaue Groesse und Magic Bytes und schreibt via
 *    `env.UPLOADS.put()`.
 */

import type { Env } from "./types";
import { constantTimeEqual } from "./auth/password.ts";
import { randomHex } from "./validation.ts";

export const UPLOAD_URL_TTL_SECONDS = 5 * 60;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export const ALLOWED_CONTENT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const UPLOAD_KINDS = ["avatar", "proof"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

const encoder = new TextEncoder();

function publicCdnUrl(env: Env): string {
  return (env.PUBLIC_CDN_URL || "").replace(/\/+$/, "");
}

function publicApiUrl(env: Env, fallbackOrigin?: string): string {
  const configured = (env.PUBLIC_API_URL || "").replace(/\/+$/, "");
  if (configured) return configured;
  return (fallbackOrigin || "").replace(/\/+$/, "");
}

export function isStorageConfigured(env: Env): boolean {
  return Boolean(
    env.UPLOADS &&
      env.UPLOAD_SIGNING_SECRET &&
      env.UPLOAD_SIGNING_SECRET.length >= 16 &&
      publicCdnUrl(env)
  );
}

async function importSigningKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function fromHex(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function canonicalPayload(key: string, contentType: string, contentLength: number, exp: number): string {
  return `${key}\n${contentType}\n${contentLength}\n${exp}`;
}

export async function signUploadParams(
  secret: string,
  key: string,
  contentType: string,
  contentLength: number,
  exp: number
): Promise<string> {
  const cryptoKey = await importSigningKey(secret);
  const sig = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(canonicalPayload(key, contentType, contentLength, exp))
  );
  return toHex(new Uint8Array(sig));
}

export async function verifyUploadSignature(
  secret: string,
  key: string,
  contentType: string,
  contentLength: number,
  exp: number,
  providedSigHex: string
): Promise<boolean> {
  const provided = fromHex(providedSigHex);
  if (!provided || provided.length !== 32) return false;
  const expectedHex = await signUploadParams(secret, key, contentType, contentLength, exp);
  const expected = fromHex(expectedHex);
  if (!expected) return false;
  return constantTimeEqual(provided, expected);
}

/**
 * Prueft die Magic Bytes eines hochgeladenen Bildes gegen den zugesicherten
 * Content-Type, damit keine HTML-/Text-Dateien als `image/jpeg` in den Bucket
 * gelangen.
 */
export function matchesMagicBytes(bytes: Uint8Array, contentType: string): boolean {
  if (contentType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (contentType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (contentType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export async function createPresignedUpload(
  env: Env,
  params: {
    userId: string;
    kind: unknown;
    contentType: unknown;
    contentLength: unknown;
    fallbackOrigin?: string;
  }
): Promise<
  | {
      ok: true;
      key: string;
      uploadUrl: string;
      publicUrl: string;
      expiresInSeconds: number;
      maxBytes: number;
    }
  | { ok: false; error: string }
> {
  if (!isStorageConfigured(env)) {
    return { ok: false, error: "Bild-Upload ist auf diesem Server nicht konfiguriert." };
  }
  if (typeof params.kind !== "string" || !UPLOAD_KINDS.includes(params.kind as UploadKind)) {
    return { ok: false, error: "Unbekannter Upload-Typ." };
  }
  if (typeof params.contentType !== "string" || !ALLOWED_CONTENT_TYPES[params.contentType]) {
    return { ok: false, error: "Ungültiges Bildformat. Erlaubt sind JPEG, PNG und WebP." };
  }
  const extension = ALLOWED_CONTENT_TYPES[params.contentType];
  const size = Number(params.contentLength);
  if (!Number.isInteger(size) || size <= 0 || size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `Das Bild ist zu groß (maximal ${Math.round(MAX_UPLOAD_BYTES / 1024)} KB).`,
    };
  }

  const key = `${params.kind}/${params.userId}/${randomHex(16)}.${extension}`;
  const exp = Math.floor(Date.now() / 1000) + UPLOAD_URL_TTL_SECONDS;
  const sig = await signUploadParams(
    env.UPLOAD_SIGNING_SECRET!,
    key,
    params.contentType,
    size,
    exp
  );

  const apiBase = publicApiUrl(env, params.fallbackOrigin);
  const uploadUrl =
    `${apiBase}/api/uploads/put/${key}` +
    `?exp=${exp}&ct=${encodeURIComponent(params.contentType)}&len=${size}&sig=${sig}`;

  return {
    ok: true,
    key,
    uploadUrl,
    publicUrl: `${publicCdnUrl(env)}/${key}`,
    expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    maxBytes: MAX_UPLOAD_BYTES,
  };
}

export function isOwnStorageUrl(env: Env, url: unknown, userId: string): boolean {
  if (!isStorageConfigured(env)) return false;
  const base = publicCdnUrl(env);
  if (typeof url !== "string" || !url.startsWith(`${base}/`)) return false;

  const key = url.slice(base.length + 1);
  if (key.includes("..") || key.includes("?") || key.includes("#")) return false;

  const match = key.match(/^([a-z]+)\/([^/]+)\/[a-f0-9]{32}\.(jpg|png|webp)$/);
  if (!match) return false;

  const [, kind, ownerId] = match;
  return UPLOAD_KINDS.includes(kind as UploadKind) && ownerId === userId;
}

export function keyFromPublicUrl(env: Env, url: unknown): string | null {
  if (!isStorageConfigured(env)) return null;
  const base = publicCdnUrl(env);
  if (typeof url !== "string" || !url.startsWith(`${base}/`)) return null;

  const key = url.slice(base.length + 1);
  if (!key || key.includes("..")) return null;
  return key;
}

export async function deleteObject(env: Env, key: string): Promise<void> {
  if (!env.UPLOADS || !key) return;
  try {
    await env.UPLOADS.delete(key);
  } catch (err) {
    console.warn(`[Storage] Objekt ${key} konnte nicht gelöscht werden:`, err instanceof Error ? err.message : err);
  }
}

export async function deleteObjectByUrl(env: Env, url: string | null | undefined): Promise<void> {
  const key = keyFromPublicUrl(env, url);
  if (key) {
    await deleteObject(env, key);
  }
}

/**
 * Entfernt alle zu einem Nutzer gehoerenden R2-Uploads (`avatar/<userId>/...`
 * und `proof/<userId>/...`). Wird bei der Kontoloeschung (`DELETE /api/users/:id`)
 * aufgerufen, damit Nutzerbilder nicht bis zum naechsten Cron-Lauf liegen bleiben.
 */
export async function deleteUserObjects(env: Env, userId: string): Promise<number> {
  if (!env.UPLOADS || !userId) return 0;
  let deleted = 0;

  for (const kind of UPLOAD_KINDS) {
    const prefix = `${kind}/${userId}/`;
    let cursor: string | undefined;
    try {
      do {
        const page = await env.UPLOADS.list({ prefix, cursor, limit: 1000 });
        const keys = page.objects.map((o) => o.key);
        if (keys.length > 0) {
          await env.UPLOADS.delete(keys);
          deleted += keys.length;
        }
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    } catch (err) {
      console.warn(
        `[Storage] Nutzer-Objekte unter ${prefix} konnten nicht gelöscht werden:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return deleted;
}
