import { roundMoney } from "../app/v2-demo/loan-demo-math";

export type LoanBalance = { principal: number; remainingBalance: number };
export type CorrectableTransaction = {
  type: string;
  amount: number;
};

/**
 * Reverses only one saved transaction. Interest never affects principal.
 * A principal advance cannot be undone after subsequent repayments would
 * leave outstanding principal negative.
 */
export function balanceAfterTransactionDeletion(
  loan: LoanBalance, transaction: CorrectableTransaction,
): LoanBalance {
  const amount = transaction.amount;
  if (!Number.isFinite(amount) || amount <= 0 ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    throw new Error("Invalid recorded transaction amount.");
  }
  switch (transaction.type) {
    case "principal_payment":
      return { ...loan, remainingBalance: roundMoney(loan.remainingBalance + amount) };
    case "interest_payment":
      return loan;
    case "additional_principal": {
      const principal = roundMoney(loan.principal - amount);
      const remainingBalance = roundMoney(loan.remainingBalance - amount);
      if (principal < 0 || remainingBalance < 0) {
        throw new Error("Cannot delete this principal advance after repayments have consumed it.");
      }
      return { principal, remainingBalance };
    }
    default:
      throw new Error("This transaction cannot be removed.");
  }
}

export type ConsolidatableLoan = LoanBalance & {
  id: number;
  status: string;
  loanType: string;
  fromBalance: boolean;
};

/** Preserve mixed From Balance principal separately from the total loan. */
export function consolidationAmounts(loans: readonly ConsolidatableLoan[]) {
  if (loans.length < 2 || new Set(loans.map((loan) => loan.id)).size !== loans.length) {
    throw new Error("Select at least two distinct loans.");
  }
  if (loans.some((loan) => loan.status !== "active")) {
    throw new Error("Only active loans can be consolidated.");
  }
  if (loans.some((loan) => loan.loanType !== loans[0].loanType)) {
    throw new Error("Loans must be the same type to consolidate.");
  }
  return {
    principal: roundMoney(loans.reduce((sum, loan) => sum + loan.principal, 0)),
    remainingBalance: roundMoney(loans.reduce((sum, loan) => sum + loan.remainingBalance, 0)),
    fromPrincipal: roundMoney(loans.filter((loan) => loan.fromBalance)
      .reduce((sum, loan) => sum + loan.principal, 0)),
    fromRemaining: roundMoney(loans.filter((loan) => loan.fromBalance)
      .reduce((sum, loan) => sum + loan.remainingBalance, 0)),
    fromBalance: loans.some((loan) => loan.fromBalance),
    loanType: loans[0].loanType,
  };
}
