import { createHash } from "node:crypto";

export type MutationRequest = { action: string; mutationId?: string };
export type SavedMutation = { userId: number; action: string };

export function validMutationId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function mutationFingerprint<T extends MutationRequest>(input: T): string {
  const { mutationId: _ignored, ...payload } = input;
  void _ignored;
  const digest = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  return input.action + ":" + digest;
}

export function matchesSavedMutation(
  receipt: SavedMutation, userId: number, fingerprint: string,
): boolean {
  return receipt.userId === userId && receipt.action === fingerprint;
}
