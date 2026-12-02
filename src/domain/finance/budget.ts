export type BudgetThreshold = 50 | 75 | 90 | 100;

export interface BudgetEvaluation {
  consumedPercent: number;
  remainingCents: bigint;
  triggeredThresholds: BudgetThreshold[];
  isExceeded: boolean;
}

const THRESHOLDS: readonly BudgetThreshold[] = [50, 75, 90, 100];

export function evaluateBudget(
  spentCents: bigint,
  limitCents: bigint
): BudgetEvaluation {
  if (limitCents <= 0n) {
    throw new Error("O limite do orçamento deve ser maior que zero.");
  }

  const triggeredThresholds = THRESHOLDS.filter(
    (t) => spentCents * 100n >= limitCents * BigInt(t)
  );

  const consumedPercent = Number((spentCents * 100n) / limitCents);

  return {
    consumedPercent,
    remainingCents: limitCents - spentCents,
    triggeredThresholds,
    isExceeded: spentCents > limitCents,
  };
}