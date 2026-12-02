export type LedgerTransactionType =
  | "INCOME"
  | "EXPENSE"
  | "TRANSFER_OUT"
  | "TRANSFER_IN"
  | "CARD_PAYMENT";

export type LedgerTransactionStatus =
  | "PENDING"
  | "PAID"
  | "RECEIVED"
  | "OVERDUE"
  | "CANCELLED";

export interface LedgerTransaction {
  accountId: string;
  amountCents: bigint;
  type: LedgerTransactionType;
  status: LedgerTransactionStatus;
}

export interface ConsolidatedSnapshot {
  totalIncomeCents: bigint;
  totalExpenseCents: bigint;
  monthlyBalanceCents: bigint;
  totalAvailableBalanceCents: bigint;
  netWorthCents: bigint;
}

export function accountBalanceDelta(tx: LedgerTransaction): bigint {
  const settled = tx.status === "PAID" || tx.status === "RECEIVED";
  if (!settled) return 0n;

  switch (tx.type) {
    case "INCOME":
    case "TRANSFER_IN":
      return tx.amountCents;
    case "EXPENSE":
    case "TRANSFER_OUT":
    case "CARD_PAYMENT":
      return -tx.amountCents;
  }
}

export function computeConsolidatedSnapshot(params: {
  accountBalancesCents: readonly bigint[];
  settledTransactionsInPeriod: readonly LedgerTransaction[];
  creditCardExpensesInPeriodCents: bigint;
  totalInvestedCents: bigint;
  totalDebtRemainingCents: bigint;
  unpaidCreditCardTotalCents: bigint;
}): ConsolidatedSnapshot {
  let totalIncomeCents = 0n;
  let directExpenseCents = 0n;

  for (const tx of params.settledTransactionsInPeriod) {
    if (tx.type === "INCOME" && tx.status === "RECEIVED") {
      totalIncomeCents += tx.amountCents;
    } else if (tx.type === "EXPENSE" && tx.status === "PAID") {
      directExpenseCents += tx.amountCents;
    }
  }

  const totalExpenseCents = directExpenseCents + params.creditCardExpensesInPeriodCents;
  const totalAvailableBalanceCents = params.accountBalancesCents.reduce(
    (sum, bal) => sum + bal,
    0n
  );

  const netWorthCents =
    totalAvailableBalanceCents +
    params.totalInvestedCents -
    params.totalDebtRemainingCents -
    params.unpaidCreditCardTotalCents;

  return {
    totalIncomeCents,
    totalExpenseCents,
    monthlyBalanceCents: totalIncomeCents - totalExpenseCents,
    totalAvailableBalanceCents,
    netWorthCents,
  };
}