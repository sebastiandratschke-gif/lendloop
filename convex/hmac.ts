/**
 * HMAC-SHA256 helpers for the secured communication between
 * Convex and n8n (shared secret: N8N_SHARED_HMAC_SECRET).
 *
 * Outgoing scheme (Convex -> n8n):
 *   signature = HMAC_SHA256(secret, "<timestamp>.<json-body>")
 *
 * Incoming scheme (n8n -> Convex):
 *   GET  /overdue-loans:      signature = HMAC_SHA256(secret, "GET|/overdue-loans|<timestamp>")
 *   POST /reminder-writeback: signature = HMAC_SHA256(secret, "<timestamp>.<raw-body>")
 *
 * Additionally, the unencrypted timestamp is always sent as a header
 * (X-LendLoop-Timestamp); receivers enforce a +/- 5 minute window
 * against replay attacks.
 */

/** Computes the HMAC-SHA256 of a message as a hex string. */
export async function hmacSha256Hex(
  secret: string,
  message: string
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message)
  );
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time string comparison (prevents timing attacks on the
 * signature verification).
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** Verifies a provided signature (hex) against the expected HMAC. */
export async function verifyHmacSha256(
  secret: string,
  message: string,
  providedHex: string
): Promise<boolean> {
  const expected = await hmacSha256Hex(secret, message);
  return timingSafeEqual(expected, providedHex);
}

/** Allowed clock skew between sender and receiver. */
export const MAX_TIMESTAMP_SKEW_MS = 5 * 60 * 1000;

/** Validates an X-LendLoop-Timestamp header for format & freshness. */
export function isValidTimestamp(headerValue: string | null): boolean {
  if (!headerValue) {
    return false;
  }
  const ts = Number(headerValue);
  if (!Number.isFinite(ts) || ts <= 0) {
    return false;
  }
  return Math.abs(Date.now() - ts) <= MAX_TIMESTAMP_SKEW_MS;
}

