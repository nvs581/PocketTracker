/**
 * V2 release environment boundaries.
 *
 * - Preview integration branch -> staging Turso and staging session secret.
 * - Production from main -> the existing live Turso and production session secret.
 * - Local/CI -> disposable SQLite, never hosted credentials.
 *
 * Never silently substitute staging data for production or vice versa.
 */
type Env = Record<string, string | undefined>;

export const V2_INTEGRATION_BRANCH = "feature/v2-database-integration";
export const V2_PRODUCTION_BRANCH = "main";

export function isV2Production(env: Env = process.env): boolean {
  if (env.VERCEL_ENV === "production") {
    return env.VERCEL_GIT_COMMIT_REF === V2_PRODUCTION_BRANCH;
  }
  return Boolean(env.DATABASE_URL?.trim());
}

export function isV2Preview(env: Env = process.env): boolean {
  return env.VERCEL_ENV === "preview" &&
    env.VERCEL_GIT_COMMIT_REF === V2_INTEGRATION_BRANCH;
}

export function isV2Deployment(env: Env = process.env): boolean {
  return isV2Preview(env) || isV2Production(env);
}

function deploymentMode(env: Env): "preview" | "production" | "local" {
  if (env.VERCEL_ENV === "production") {
    if (!isV2Production(env)) {
      throw new Error("V2 Production requires the main branch.");
    }
    return "production";
  }
  if (env.VERCEL_ENV === "preview") {
    if (!isV2Preview(env)) {
      throw new Error("V2 Preview is restricted to the integration branch.");
    }
    return "preview";
  }
  if (env.VERCEL) {
    throw new Error("Unexpected hosted environment; refusing V2 database access.");
  }
  return "local";
}

function validTursoUrl(url: string, environment: "preview" | "production"): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "libsql:" || !!parsed.username || !!parsed.password ||
        !!parsed.search || !!parsed.hash || !parsed.hostname.endsWith(".turso.io")) {
      return false;
    }
    const isStagingHostname = parsed.hostname.includes("v2-staging");
    return environment === "preview" ? isStagingHostname : !isStagingHostname;
  } catch {
    return false;
  }
}

export function v2DatabaseConfig(env: Env = process.env) {
  const mode = deploymentMode(env);
  if (mode === "local") {
    return { url: "file:./dev.db", authToken: undefined };
  }

  const url = (mode === "production"
    ? env.DATABASE_URL : env.STAGING_DATABASE_URL)?.trim() ?? "";
  const authToken = (mode === "production"
    ? env.TURSO_AUTH_TOKEN : env.STAGING_TURSO_AUTH_TOKEN)?.trim();

  if (!validTursoUrl(url, mode) || !authToken) {
    throw new Error(
      "V2 " + mode + " database connection is missing or targets the wrong Turso environment."
    );
  }

  return { url, authToken };
}

export function v2SessionSecret(env: Env = process.env): string {
  const mode = deploymentMode(env);
  const secret = (mode === "preview"
    ? env.STAGING_SESSION_SECRET : env.SESSION_SECRET)?.trim();
  if (!secret) {
    throw new Error(
      mode === "preview"
        ? "V2 Preview requires a separate STAGING_SESSION_SECRET."
        : "SESSION_SECRET is required."
    );
  }
  return secret;
}
