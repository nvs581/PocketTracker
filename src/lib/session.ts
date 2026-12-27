import "server-only";
import { headers } from "next/headers";
import { auth } from "./better-auth";
import { prisma, isDatabaseConfigured } from "./prisma";

export type SessionPayload = {
  userId: number;
  email: string;
};

/**
 * Resolves the current Better Auth user to our Prisma User row.
 * Returns null in Guest / Local Browser Mode (or if DATABASE_URL is not configured).
 */
export async function getSessionPayload(): Promise<SessionPayload | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    const authUser = session?.user;
    if (!authUser?.email) {
      return null;
    }

    const normalizedEmail = authUser.email.trim().toLowerCase();

    let dbUser = await prisma.user.findUnique({
      where: { authUserId: authUser.id },
      select: { id: true, email: true },
    });

    if (!dbUser) {
      dbUser = await prisma.user.upsert({
        where: { email: normalizedEmail },
        update: { authUserId: authUser.id },
        create: { email: normalizedEmail, authUserId: authUser.id },
        select: { id: true, email: true },
      });
    }

    return { userId: dbUser.id, email: dbUser.email };
  } catch {
    return null;
  }
}

export async function deleteSession() {
  if (!isDatabaseConfigured()) return;
  try {
    await auth.api.signOut({
      headers: await headers(),
    });
  } catch {
    // ignore sign-out errors when no active session
  }
}
