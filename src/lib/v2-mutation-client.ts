/**
 * Reuse the same request UUID after an ambiguous network failure. Clear the
 * attempt only after the server confirms success, allowing an intentional
 * identical later transaction to receive a different UUID.
 */
export type PendingMutation = { payload: string; id: string };
export type PendingMutationRef = { current: PendingMutation | null };

export function mutationRequestBody(action: object, pending: PendingMutationRef): string {
  const payload = JSON.stringify(action);
  const prior = pending.current;
  const id = prior?.payload === payload ? prior.id : crypto.randomUUID();
  pending.current = { payload, id };
  return JSON.stringify({ ...action, mutationId: id });
}
