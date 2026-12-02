export interface StatementReference {
  referenceYear: number;
  referenceMonth: number;
}

export function resolveStatementReference(
  purchaseDate: Date,
  closingDay: number
): StatementReference {
  if (!Number.isInteger(closingDay) || closingDay < 1 || closingDay > 31) {
    throw new Error("Dia de fechamento inválido.");
  }

  const year = purchaseDate.getUTCFullYear();
  const month = purchaseDate.getUTCMonth() + 1;
  const day = purchaseDate.getUTCDate();

  if (day >= closingDay) {
    return month === 12
      ? { referenceYear: year + 1, referenceMonth: 1 }
      : { referenceYear: year, referenceMonth: month + 1 };
  }

  return { referenceYear: year, referenceMonth: month };
}

export function advanceStatementReference(
  ref: StatementReference,
  months: number
): StatementReference {
  const zeroBasedMonth = ref.referenceYear * 12 + (ref.referenceMonth - 1) + months;
  return {
    referenceYear: Math.floor(zeroBasedMonth / 12),
    referenceMonth: (zeroBasedMonth % 12) + 1,
  };
}

export function calculateAvailableCreditLimit(
  limitCents: bigint,
  unpaidInstallmentsCents: bigint,
  partialPaymentsOnOpenStatementsCents: bigint = 0n
): bigint {
  const committed = unpaidInstallmentsCents - partialPaymentsOnOpenStatementsCents;
  return limitCents - (committed > 0n ? committed : 0n);
}