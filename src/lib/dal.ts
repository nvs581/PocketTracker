import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSessionPayload } from "./session";

export const verifySession = cache(async () => {
  const session = await getSessionPayload();
  if (!session) redirect("/login");
  return session;
});

export const getCurrentUser = cache(async () => {
  return getSessionPayload();
});
