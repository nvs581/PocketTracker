import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Code requests and guesses are limited per email in the shared database, not
 * in a process-local Map (which resets across Vercel instances).
 */
export const OTP_WINDOW_MS = 15 * 60_000;
export const OTP_SEND_COOLDOWN_MS = 60_000;
export const OTP_MAX_SENDS_PER_WINDOW = 3;
export const OTP_MAX_GUESSES_PER_CODE = 5;

/**
 * Number of whole seconds before a request can be retried. Uses the same
 * persisted issuance timestamps as the server-side request limit.
 */
export function otpRetryAfterSeconds(
  recentCodes: readonly { createdAt: Date }[], now: Date,
): number {
  const nowMs = now.getTime();
  const withinWindow = recentCodes
    .map((entry) => entry.createdAt.getTime())
    .filter((timestamp) => timestamp >= nowMs - OTP_WINDOW_MS && timestamp <= nowMs)
    .sort((a, b) => b - a);
  const cooldownMs = withinWindow.length
    ? withinWindow[0] + OTP_SEND_COOLDOWN_MS - nowMs : 0;
  const quotaMs = withinWindow.length >= OTP_MAX_SENDS_PER_WINDOW
    ? withinWindow[OTP_MAX_SENDS_PER_WINDOW - 1] + OTP_WINDOW_MS - nowMs : 0;
  return Math.max(0, Math.ceil(Math.max(cooldownMs, quotaMs) / 1000));
}

export function canSendOtp(
  recentCodes: readonly { createdAt: Date }[], now: Date,
): boolean {
  return otpRetryAfterSeconds(recentCodes, now) === 0;
}

export function hashOtp(email: string, code: string, secret: string): string {
  return createHmac("sha256", secret)
    .update("buta:otp:v1:" + email.trim().toLowerCase() + ":" + code)
    .digest("hex");
}

export function matchesOtp(
  storedCode: string, email: string, candidate: string, secret: string,
): boolean {
  if (!/^\d{6}$/.test(candidate)) return false;
  const expected = Buffer.from(hashOtp(email, candidate, secret), "hex");
  if (/^[a-f0-9]{64}$/i.test(storedCode)) {
    return timingSafeEqual(Buffer.from(storedCode, "hex"), expected);
  }
  // Compat with the original plaintext rows. Old codes expire in 10 minutes
  // and no new plaintext code is stored after this change.
  return /^\d{6}$/.test(storedCode) &&
    timingSafeEqual(Buffer.from(storedCode), Buffer.from(candidate));
}
