import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";
import { matchesSavedMutation, mutationFingerprint, validMutationId, type MutationRequest } from "./v2-mutation-policy";

export type ReceiptDecision = "new" | "replay" | "conflict" | "missing";

/**
 * Receipts are tied to both an authenticated user and the exact submitted
 * payload. A guessed/reused request ID can never replay another account.
 */
export async function receiptDecision(
  input: MutationRequest, userId: number,
): Promise<ReceiptDecision> {
  if (!validMutationId(input.mutationId)) return "missing";
  const existing = await prisma.v2MutationReceipt.findUnique({
    where: { id: input.mutationId },
    select: { userId: true, action: true },
  });
  if (!existing) return "new";
  return matchesSavedMutation(existing, userId, mutationFingerprint(input))
    ? "replay" : "conflict";
}

/** Must be executed *inside the same transaction* as the money mutation. */
export async function claimReceipt(
  tx: Prisma.TransactionClient, input: MutationRequest, userId: number,
) {
  if (!validMutationId(input.mutationId)) {
    throw new Error("A valid mutation identifier is required.");
  }
  await tx.v2MutationReceipt.create({ data: {
    id: input.mutationId,
    userId,
    action: mutationFingerprint(input),
    response: JSON.stringify({ status: "committed" }),
  } });
}

/** Only unique-receipt races qualify for readback of a committed result. */
export function couldBeReceiptRace(error: unknown): boolean {
  return typeof error === "object" && error !== null &&
    "code" in error && (error as { code?: unknown }).code === "P2002";
}
