import { describe, expect, it } from "vitest";
import { matchesSavedMutation, mutationFingerprint, validMutationId } from "./v2-mutation-policy";

describe("financial mutation receipts", () => {
  const first = { action: "operation", id: 10, operation: { kind: "payment", principal: 50, interest: 0 }, mutationId: "86150f24-aaf4-43bb-ae13-8434328ff312" };
  it("binds the receipt to its financial payload regardless of request id", () => {
    expect(mutationFingerprint(first)).toBe(mutationFingerprint({
      ...first, mutationId: "31c36a12-9b72-4133-978a-0d5297f571ca",
    }));
    expect(mutationFingerprint(first)).not.toBe(mutationFingerprint({
      ...first, operation: { ...first.operation, principal: 100 },
    }));
  });
  it("requires a valid UUID and refuses replay across users", () => {
    expect(validMutationId(first.mutationId)).toBe(true);
    expect(validMutationId("123")).toBe(false);
    const receipt = { userId: 4, action: mutationFingerprint(first) };
    expect(matchesSavedMutation(receipt, 4, receipt.action)).toBe(true);
    expect(matchesSavedMutation(receipt, 5, receipt.action)).toBe(false);
  });
});
