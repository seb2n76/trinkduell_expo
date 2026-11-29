/**
 * Bild-Uploads ueber R2-Binding + vom Worker selbst signierte PUT-URL.
 *
 * - `GET /api/uploads/config`: meldet dem Client, ob Uploads aktiv sind.
 * - `POST /api/uploads/presign`: liefert die gleiche JSON-Form wie bisher
 *   (`uploadUrl`, `publicUrl`, `key`, `expiresInSeconds`), aber `uploadUrl`
 *   zeigt auf `PUT /api/uploads/put/<key>?exp=...&ct=...&len=...&sig=...`.
 * - `PUT /api/uploads/put/:kind/:userId/:filename`: prueft HMAC-Signatur,
 *   Ablauf, Content-Type, Groesse und Magic Bytes und schreibt via
 *   `env.UPLOADS.put()`.
 */

import { Hono } from "hono";
import type { AppEnv } from "../types";
import { authenticate, getJsonBody } from "../middleware";
import { HOUR, rateLimit } from "../rateLimit";
import {
  ALLOWED_CONTENT_TYPES,
  createPresignedUpload,
  isStorageConfigured,
  matchesMagicBytes,
  MAX_UPLOAD_BYTES,
  UPLOAD_KINDS,
  verifyUploadSignature,
} from "../storage";
import type { UploadKind } from "../storage";

export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.get("/config", authenticate, (c) => {
  return c.json({
    enabled: isStorageConfigured(c.env),
    maxBytes: MAX_UPLOAD_BYTES,
    contentTypes: Object.keys(ALLOWED_CONTENT_TYPES),
  });
});

uploadRoutes.post(
  "/presign",
  authenticate,
  rateLimit({ scope: "presign", ipMax: 120, windowMs: HOUR }),
  async (c) => {
    if (!isStorageConfigured(c.env)) {
      return c.json({ error: "Bild-Upload ist auf diesem Server nicht konfiguriert." }, 503);
    }

    const body = getJsonBody(c);
    const result = await createPresignedUpload(c.env, {
      userId: c.get("userId"),
      kind: body.kind,
      contentType: body.contentType,
      contentLength: body.contentLength,
      fallbackOrigin: new URL(c.req.url).origin,
    });

    if (!result.ok) {
      return c.json({ error: result.error }, 400);
    }

    return c.json({
      uploadUrl: result.uploadUrl,
      publicUrl: result.publicUrl,
      key: result.key,
      expiresInSeconds: result.expiresInSeconds,
    });
  }
);

// Signierter direkter Upload in den R2-Bucket (ohne JWT, da die HMAC-Signatur
// den Upload auf genau einen Schluessel, Content-Type, Groesse und Ablaufzeit
// begrenzt — identisch zum bisherigen S3-Presigned-PUT).
uploadRoutes.put("/put/:kind/:userId/:filename", async (c) => {
  if (!isStorageConfigured(c.env)) {
    return c.json({ error: "Bild-Upload ist auf diesem Server nicht konfiguriert." }, 503);
  }

  const kind = c.req.param("kind");
  const userId = c.req.param("userId");
  const filename = c.req.param("filename");

  if (
    !UPLOAD_KINDS.includes(kind as UploadKind) ||
    !/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(filename) ||
    !userId ||
    userId.includes("..")
  ) {
    return c.json({ error: "Ungültiger Upload-Pfad." }, 400);
  }

  const key = `${kind}/${userId}/${filename}`;
  const expParam = c.req.query("exp");
  const ctParam = c.req.query("ct");
  const lenParam = c.req.query("len");
  const sigParam = c.req.query("sig");

  if (!expParam || !ctParam || !lenParam || !sigParam) {
    return c.json({ error: "Signaturparameter fehlen." }, 403);
  }

  const exp = Number.parseInt(expParam, 10);
  const expectedLen = Number.parseInt(lenParam, 10);
  if (
    !Number.isInteger(exp) ||
    !Number.isInteger(expectedLen) ||
    expectedLen <= 0 ||
    expectedLen > MAX_UPLOAD_BYTES
  ) {
    return c.json({ error: "Ungültige Signaturparameter." }, 403);
  }

  if (Math.floor(Date.now() / 1000) > exp) {
    return c.json({ error: "Die Upload-URL ist abgelaufen." }, 403);
  }

  if (!ALLOWED_CONTENT_TYPES[ctParam]) {
    return c.json({ error: "Ungültiges Bildformat." }, 400);
  }

  const validSig = await verifyUploadSignature(
    c.env.UPLOAD_SIGNING_SECRET!,
    key,
    ctParam,
    expectedLen,
    exp,
    sigParam
  );
  if (!validSig) {
    return c.json({ error: "Ungültige Upload-Signatur." }, 403);
  }

  // Content-Type-Header muss zum signierten Typ passen (Schutz vor Stored-XSS).
  const reqContentType = (c.req.header("content-type") || "").split(";")[0].trim().toLowerCase();
  if (reqContentType !== ctParam) {
    return c.json({ error: "Content-Type stimmt nicht mit der Signatur überein." }, 400);
  }

  const declaredLengthHeader = c.req.header("content-length");
  if (declaredLengthHeader !== undefined) {
    const declared = Number(declaredLengthHeader);
    if (!Number.isFinite(declared) || declared > MAX_UPLOAD_BYTES) {
      return c.json({ error: "Das Bild ist zu groß." }, 413);
    }
    if (declared !== expectedLen) {
      return c.json({ error: "Dateigröße stimmt nicht mit der Signatur überein." }, 400);
    }
  }

  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_UPLOAD_BYTES) {
    return c.json({ error: "Das Bild ist zu groß." }, 413);
  }
  if (buf.byteLength !== expectedLen) {
    return c.json({ error: "Dateigröße stimmt nicht mit der Signatur überein." }, 400);
  }

  const bytes = new Uint8Array(buf);
  if (!matchesMagicBytes(bytes, ctParam)) {
    return c.json({ error: "Die Datei entspricht nicht dem angegebenen Bildformat." }, 400);
  }

  await c.env.UPLOADS.put(key, bytes, {
    httpMetadata: {
      contentType: ctParam,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  return c.json({ ok: true, key }, 200);
});
