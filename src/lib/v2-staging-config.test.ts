import { describe, expect, it } from "vitest";
import { v2DatabaseConfig, v2SessionSecret, isV2Deployment, isV2Production, isV2Preview, V2_INTEGRATION_BRANCH } from "./v2-staging-config";

const base = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: V2_INTEGRATION_BRANCH,
  STAGING_DATABASE_URL: "libsql://project-buta-v2-staging-org.turso.io",
  STAGING_TURSO_AUTH_TOKEN: "staging-token",
  STAGING_SESSION_SECRET: "stage-only-secret",
  DATABASE_URL: "libsql://live-production-org.turso.io",
  TURSO_AUTH_TOKEN: "production-token",
  SESSION_SECRET: "production-session-secret",
};

describe("V2 staging credentials", () => {
  it("uses only staging credentials in preview, even when production variables are present", () => {
    expect(v2DatabaseConfig(base)).toEqual({
      url: base.STAGING_DATABASE_URL,
      authToken: base.STAGING_TURSO_AUTH_TOKEN,
    });
    expect(v2SessionSecret(base)).toBe(base.STAGING_SESSION_SECRET);
  });

  it("refuses missing staging DB credentials instead of falling back to production", () => {
    const { STAGING_TURSO_AUTH_TOKEN: unused, ...noToken } = base;
    expect(unused).toBeDefined();
    expect(() => v2DatabaseConfig(noToken)).toThrow("wrong Turso environment");
    const { STAGING_DATABASE_URL: removed, ...noUrl } = base;
    expect(removed).toBeDefined();
    expect(() => v2DatabaseConfig(noUrl)).toThrow("wrong Turso environment");
  });

  it("does not use production session secrets for Preview", () => {
    const { STAGING_SESSION_SECRET: removed, ...missingSecret } = base;
    expect(removed).toBeDefined();
    expect(() => v2SessionSecret(missingSecret)).toThrow("STAGING_SESSION_SECRET");
  });

  it("uses only production credentials on the Production main branch", () => {
    const prod = { ...base, VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main" };
    expect(v2DatabaseConfig(prod)).toEqual({
      url: base.DATABASE_URL,
      authToken: base.TURSO_AUTH_TOKEN,
    });
    expect(v2SessionSecret(prod)).toBe(base.SESSION_SECRET);
    expect(isV2Production(prod)).toBe(true);
    expect(isV2Deployment(prod)).toBe(true);
    expect(isV2Preview(prod)).toBe(false);
  });

  it("refuses to run another branch in Production", () => {
    expect(() => v2DatabaseConfig({ ...base, VERCEL_ENV: "production" }))
      .toThrow("Production requires the main branch");
  });

  it("cannot point a Production deployment at the staging database", () => {
    const prod = {
      ...base, VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main",
      DATABASE_URL: base.STAGING_DATABASE_URL,
    };
    expect(() => v2DatabaseConfig(prod)).toThrow("wrong Turso environment");
  });

  it("cannot point a Preview deployment at the production database", () => {
    expect(() => v2DatabaseConfig({ ...base, STAGING_DATABASE_URL: base.DATABASE_URL }))
      .toThrow("wrong Turso environment");
  });

  it("rejects unrelated preview branches", () => {
    expect(() => v2DatabaseConfig({ ...base, VERCEL_GIT_COMMIT_REF: "main" })).toThrow("integration branch");
  });

  it("uses local SQLite in development rather than a production remote", () => {
    const local = {
      DATABASE_URL: base.DATABASE_URL,
      TURSO_AUTH_TOKEN: base.TURSO_AUTH_TOKEN,
      SESSION_SECRET: "local-only",
    };
    expect(v2DatabaseConfig(local)).toEqual({ url: "file:./dev.db", authToken: undefined });
    expect(v2SessionSecret(local)).toBe("local-only");
  });
});
