import { describe, expect, it } from "vitest";
import {
  OTP_MAX_GUESSES_PER_CODE, canSendOtp, otpRetryAfterSeconds, hashOtp, matchesOtp,
} from "./v2-otp-policy";

const now = new Date("2026-11-07T04:00:00.000Z");
const ago = (seconds: number) => ({ createdAt: new Date(now.getTime() - seconds * 1000) });

describe("OTP request and attempt limits", () => {
  it("allows a first send, but not a second within 60 seconds", () => {
    expect(canSendOtp([], now)).toBe(true);
    expect(canSendOtp([ago(59)], now)).toBe(false);
    expect(canSendOtp([ago(60)], now)).toBe(true);
  });
  it("blocks the fourth request in 15 minutes and releases after the window", () => {
    expect(canSendOtp([ago(61), ago(180), ago(480)], now)).toBe(false);
    expect(canSendOtp([ago(901), ago(180), ago(480)], now)).toBe(true);
  });
  it("returns an exact 1-minute retry timer on first repeated request", () => {
    expect(otpRetryAfterSeconds([ago(1)], now)).toBe(59);
    expect(otpRetryAfterSeconds([ago(59)], now)).toBe(1);
    expect(otpRetryAfterSeconds([ago(60)], now)).toBe(0);
  });
  it("returns quota expiration when three codes are already issued", () => {
    expect(otpRetryAfterSeconds([ago(61), ago(180), ago(480)], now)).toBe(420);
    expect(otpRetryAfterSeconds([ago(899), ago(800), ago(700)], now)).toBe(1);
    expect(otpRetryAfterSeconds([ago(901), ago(950), ago(1300)], now)).toBe(0);
  });
  it("never tells users to retry sooner than the longer active restriction", () => {
    expect(otpRetryAfterSeconds([ago(10), ago(80), ago(140)], now)).toBe(760);
    expect(otpRetryAfterSeconds([], now)).toBe(0);
  });
  it("limits each issued code to five guesses", () => {
    expect(OTP_MAX_GUESSES_PER_CODE).toBe(5);
  });
});
describe("OTP code storage", () => {
  const secret = "test-secret-only";
  it("stores only a keyed digest, not the six-digit code", () => {
    const digest = hashOtp("Some@Example.com", "123456", secret);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toContain("123456");
    expect(matchesOtp(digest, "some@example.com", "123456", secret)).toBe(true);
    expect(matchesOtp(digest, "some@example.com", "123457", secret)).toBe(false);
    expect(matchesOtp(digest, "another@example.com", "123456", secret)).toBe(false);
  });
  it("accepts an unexpired legacy plaintext code for backwards compatibility", () => {
    expect(matchesOtp("654321", "a@example.com", "654321", secret)).toBe(true);
    expect(matchesOtp("654321", "a@example.com", "654320", secret)).toBe(false);
    expect(matchesOtp("654321", "a@example.com", "123", secret)).toBe(false);
  });
});
