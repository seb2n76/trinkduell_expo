/**
 * Passwort-Hashing ueber WebCrypto PBKDF2-SHA256.
 *
 * bcryptjs in reinem JS sprengt das 10-ms-CPU-Limit des kostenlosen
 * Cloudflare-Workers-Plans. WebCrypto laeuft nativ in C++ (BoringSSL) und
 * bleibt deutlich darunter.
 *
 * Format: `pbkdf2-sha256$<iterationen>$<salt-b64>$<hash-b64>`
 * Die Iterationszahl steht im Hash, damit sie spaeter angehoben werden kann:
 * beim naechsten erfolgreichen Login wird automatisch neu gehasht, sobald der
 * gespeicherte Wert unter PBKDF2_ITERATIONS liegt.
 */

// Gewaehlt nach lokaler Messung (WebCrypto PBKDF2-SHA256):
//   10 000 -> ~1,3 ms | 25 000 -> ~3,2 ms | 50 000 -> ~6,2 ms | 100 000 -> ~12,4 ms
// Mit 25 000 bleibt sowohl ein Login/Registrieren (~3,2 ms) als auch ein
// Passwortwechsel (Verify + Hash = ~6,3 ms) deutlich unter dem 10-ms-CPU-Limit
// des kostenlosen Workers-Plans (Untergrenze 10 000).
// Bei Wechsel auf Workers Paid auf 100 000 (WebCrypto-Maximum in Workers) anheben;
// bestehende Hashes werden beim naechsten Login automatisch hochgestuft.
export const PBKDF2_ITERATIONS = 25_000;

const HASH_PREFIX = "pbkdf2-sha256";
const SALT_BYTES = 16;
const DERIVED_BITS = 256;

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array | null {
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/** Vergleich in konstanter Zeit fuer gleichlange Bytefolgen. */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivePbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt as BufferSource,
      iterations,
    },
    keyMaterial,
    DERIVED_BITS
  );
  return new Uint8Array(derived);
}

export async function hashPassword(password: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const hash = await derivePbkdf2(password, salt, iterations);
  return `${HASH_PREFIX}$${iterations}$${toBase64(salt)}$${toBase64(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== HASH_PREFIX) return false;

  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) {
    return false;
  }

  const salt = fromBase64(parts[2]);
  const expected = fromBase64(parts[3]);
  if (!salt || !expected || salt.length === 0 || expected.length !== DERIVED_BITS / 8) {
    return false;
  }

  const actual = await derivePbkdf2(password, salt, iterations);
  return constantTimeEqual(actual, expected);
}

/** True, wenn der gespeicherte Hash mit weniger Iterationen erstellt wurde als aktuell gefordert. */
export function needsRehash(stored: string): boolean {
  if (!stored || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== HASH_PREFIX) return true;
  const iterations = Number.parseInt(parts[1], 10);
  return !Number.isInteger(iterations) || iterations < PBKDF2_ITERATIONS;
}
