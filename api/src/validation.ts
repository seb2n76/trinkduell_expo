/**
 * Eingabevalidierung und ID-/Code-Helfer — 1:1 aus server/index.js uebernommen,
 * inklusive exakter Grenzen und deutscher Fehlermeldungen.
 */

import type { Env } from "./types";
import { isOwnStorageUrl } from "./storage.ts";

export const AVATAR_MAX_BYTES = 8 * 1024 * 1024;
export const DEFAULT_MAX_BODY_BYTES = 256 * 1024;

export const LIMITS = {
  username: { min: 3, max: 24 },
  email: { max: 254 },
  password: { min: 8, max: 200 },
  messageContent: { max: 2000 },
  postText: { max: 1000 },
  groupName: { min: 2, max: 40 },
  eventName: { min: 2, max: 60 },
  drinkName: { min: 1, max: 60 },
  questTitle: { min: 2, max: 80 },
} as const;

// Letters (incl. umlauts), digits, and a few separators. Deliberately no
// whitespace and no control characters: usernames are the join key for
// friendships and appear verbatim in push notifications.
export const USERNAME_PATTERN = /^[A-Za-z0-9ÄÖÜäöüß._-]+$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type ValidationResult<T = string> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function validateText(
  raw: unknown,
  label: string,
  options: { min?: number; max?: number; pattern?: RegExp; patternHint?: string } = {}
): ValidationResult {
  const { min = 1, max, pattern, patternHint } = options;
  if (typeof raw !== "string") {
    return { ok: false, error: `${label} fehlt oder hat ein ungültiges Format.` };
  }
  const value = raw.trim();
  if (value.length < min) {
    return {
      ok: false,
      error:
        min === 1
          ? `${label} darf nicht leer sein.`
          : `${label} muss mindestens ${min} Zeichen lang sein.`,
    };
  }
  if (max && value.length > max) {
    return { ok: false, error: `${label} darf höchstens ${max} Zeichen lang sein.` };
  }
  // Control characters would break rendering and log output wherever the value
  // is echoed back.
  if (/[\x00-\x1f\x7f]/.test(value)) {
    return { ok: false, error: `${label} enthält ungültige Zeichen.` };
  }
  if (pattern && !pattern.test(value)) {
    return { ok: false, error: patternHint || `${label} enthält ungültige Zeichen.` };
  }
  return { ok: true, value };
}

/**
 * Validates an EAN-8 or EAN-13 barcode, check digit included.
 */
export function validateEan(raw: unknown): ValidationResult {
  if (typeof raw !== "string") {
    return { ok: false, error: "Barcode fehlt." };
  }
  const value = raw.trim();
  if (!/^\d{8}$|^\d{13}$/.test(value)) {
    return { ok: false, error: "Barcode muss 8 oder 13 Ziffern haben." };
  }

  const digits = value.split("").map(Number);
  const check = digits.pop()!;
  let sum = 0;
  for (let i = digits.length - 1, weight = 3; i >= 0; i--, weight = weight === 3 ? 1 : 3) {
    sum += digits[i] * weight;
  }
  if ((10 - (sum % 10)) % 10 !== check) {
    return { ok: false, error: "Barcode ist ungültig (Prüfziffer stimmt nicht)." };
  }

  return { ok: true, value };
}

export function validateAvatarDataUrl(raw: unknown): ValidationResult {
  if (typeof raw !== "string") {
    return { ok: false, error: "Bilddaten fehlen." };
  }
  if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    return { ok: false, error: "Ungültiges Bildformat. Erlaubt sind JPEG, PNG, WebP und GIF." };
  }
  if (raw.length > AVATAR_MAX_BYTES) {
    return { ok: false, error: "Das Bild ist zu groß." };
  }
  return { ok: true, value: raw };
}

export function validateImageReference(env: Env, raw: unknown, userId: string): ValidationResult {
  if (typeof raw !== "string") {
    return { ok: false, error: "Bilddaten fehlen." };
  }
  if (raw.startsWith("data:")) {
    return validateAvatarDataUrl(raw);
  }
  if (isOwnStorageUrl(env, raw, userId)) {
    return { ok: true, value: raw };
  }
  return { ok: false, error: "Ungültige Bildreferenz." };
}

export function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/** Kryptographisch gleichverteilte Zufallszahl in [min, max). */
export function randomInt(min: number, max: number): number {
  const range = max - min;
  if (range <= 0) return min;
  const maxValid = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= maxValid);
  return min + (value % range);
}

export function generateUniqueId(prefix: string): string {
  const timestamp = Date.now();
  const random = randomInt(0, 1_000_000);
  return `${prefix}-${timestamp}-${random}`;
}

export function generateInviteCode(): string {
  return randomHex(4).toUpperCase();
}
