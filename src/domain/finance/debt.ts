export interface DebtSimItem {
  id: string;
  name: string;
  remainingBalanceCents: bigint;
  monthlyInterestRateBps: number; // ex: 199 = 1,99% a.m.
  minimumPaymentCents: bigint;
}

export type PayoffStrategy = "AVALANCHE" | "SNOWBALL";

export interface PayoffSimulationResult {
  strategy: PayoffStrategy;
  monthsToPayoff: number;
  totalPaidCents: bigint;
  totalInterestCents: bigint;
  unpayable: boolean;
  payoffOrder: Array<{ debtId: string; name: string; paidOffMonth: number }>;
}

/**
 * Simula quitacao de multiplas dividas usando estrategia Avalanche (maior juros)
 * ou Bola de Neve (menor saldo), aplicando um aporte extra mensal opcional.
 */
export function simulateDebtPayoff(
  debts: readonly DebtSimItem[],
  strategy: PayoffStrategy,
  extraMonthlyPaymentCents: bigint = 0n,
  maxMonths = 600
): PayoffSimulationResult {
  const active = debts
    .filter((d) => d.remainingBalanceCents > 0n)
    .map((d) => ({
      id: d.id,
      name: d.name,
      balance: d.remainingBalanceCents,
      rateBps: BigInt(Math.max(0, d.monthlyInterestRateBps)),
      minPay: d.minimumPaymentCents > 0n ? d.minimumPaymentCents : 100n,
      paidOffMonth: 0,
    }));

  if (active.length === 0) {
    return {
      strategy,
      monthsToPayoff: 0,
      totalPaidCents: 0n,
      totalInterestCents: 0n,
      unpayable: false,
      payoffOrder: [],
    };
  }

  let month = 0;
  let totalPaidCents = 0n;
  let totalInterestCents = 0n;
  const payoffOrder: Array<{ debtId: string; name: string; paidOffMonth: number }> = [];

  while (active.some((d) => d.balance > 0n) && month < maxMonths) {
    month += 1;

    // 1. Aplica juros mensais (basis points: 10000 = 100%)
    for (const d of active) {
      if (d.balance <= 0n) continue;
      const interest = (d.balance * d.rateBps + 5_000n) / 10_000n;
      d.balance += interest;
      totalInterestCents += interest;
    }

    // 2. Paga minimo de cada divida ativa
    let freedCash = extraMonthlyPaymentCents > 0n ? extraMonthlyPaymentCents : 0n;
    for (const d of active) {
      if (d.balance <= 0n) {
        freedCash += d.minPay;
        continue;
      }
      const pay = d.balance < d.minPay ? d.balance : d.minPay;
      d.balance -= pay;
      totalPaidCents += pay;
      if (d.balance === 0n) {
        d.paidOffMonth = month;
        payoffOrder.push({ debtId: d.id, name: d.name, paidOffMonth: month });
        freedCash += d.minPay - pay;
      }
    }

    // 3. Direciona excedente conforme estrategia
    if (freedCash > 0n) {
      const remaining = active.filter((d) => d.balance > 0n);
      remaining.sort((a, b) => {
        if (strategy === "AVALANCHE") {
          if (a.rateBps !== b.rateBps) return a.rateBps < b.rateBps ? 1 : -1;
          return a.balance < b.balance ? -1 : 1;
        }
        if (a.balance !== b.balance) return a.balance < b.balance ? -1 : 1;
        return a.rateBps < b.rateBps ? 1 : -1;
      });

      for (const d of remaining) {
        if (freedCash <= 0n) break;
        const extraPay = d.balance < freedCash ? d.balance : freedCash;
        d.balance -= extraPay;
        freedCash -= extraPay;
        totalPaidCents += extraPay;
        if (d.balance === 0n) {
          d.paidOffMonth = month;
          payoffOrder.push({ debtId: d.id, name: d.name, paidOffMonth: month });
        }
      }
    }
  }

  return {
    strategy,
    monthsToPayoff: month,
    totalPaidCents,
    totalInterestCents,
    unpayable: active.some((d) => d.balance > 0n),
    payoffOrder,
  };
}