import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma, isDatabaseConfigured } from "./prisma";

export function isGoogleAuthConfigured(): boolean {
  return Boolean(
    isDatabaseConfigured() &&
      process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

const globalForAuth = globalThis as unknown as {
  auth: ReturnType<typeof createAuth> | undefined;
};

function createAuth() {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  const trustedOrigins = [
    "http://localhost:3000",
    "https://pocket-tracker-flax.vercel.app",
    "https://pocket-tracker-matisaludez-2433s-projects.vercel.app",
    process.env.BETTER_AUTH_URL?.trim(),
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
  ].filter((v): v is string => Boolean(v));

  return betterAuth({
    appName: "PocketTracker",
    secret:
      process.env.BETTER_AUTH_SECRET?.trim() ||
      "pockettracker-dev-secret-change-in-production",
    baseURL:
      process.env.BETTER_AUTH_URL?.trim() ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : "http://localhost:3000"),
    trustedOrigins,
    database: isDatabaseConfigured()
      ? prismaAdapter(prisma, { provider: "postgresql" })
      : undefined,
    user: { modelName: "authUser" },
    session: { modelName: "authSession" },
    account: { modelName: "authAccount" },
    verification: { modelName: "authVerification" },
    socialProviders:
      googleClientId && googleClientSecret
        ? {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
            },
          }
        : undefined,
  });
}

export const auth = globalForAuth.auth ?? createAuth();

if (process.env.NODE_ENV !== "production") {
  globalForAuth.auth = auth;
}
