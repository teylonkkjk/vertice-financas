import { prisma } from "@/lib/db";
import {
  computeConsolidatedSnapshot,
  type LedgerTransactionStatus,
  type LedgerTransactionType,
} from "@/domain/finance/ledger";

export type DashboardPeriod =
  | "today"
  | "week"
  | "month"
  | "quarter"
  | "semester"
  | "year"
  | "custom";

const MONTH_LABELS = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

export function resolveDateRange(
  period: DashboardPeriod,
  customStart?: Date,
  customEnd?: Date,
  now = new Date()
): { start: Date; end: Date; prevStart: Date; prevEnd: Date } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();

  let start: Date;
  let end: Date;

  switch (period) {
    case "today":
      start = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));
      break;
    case "week":
      start = new Date(Date.UTC(y, m, d - 6, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));
      break;
    case "quarter":
      start = new Date(Date.UTC(y, m - 2, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      break;
    case "semester":
      start = new Date(Date.UTC(y, m - 5, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      break;
    case "year":
      start = new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
      break;
    case "custom":
      start = customStart ?? new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
      end = customEnd ?? new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      break;
    case "month":
    default:
      start = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      break;
  }

  const durationMs = end.getTime() - start.getTime() + 1;
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(start.getTime() - durationMs);

  return { start, end, prevStart, prevEnd };
}

export async function getDashboardSummary(
  userId: string,
  period: DashboardPeriod = "month",
  customStart?: Date,
  customEnd?: Date
) {
  const { start, end, prevStart, prevEnd } = resolveDateRange(
    period,
    customStart,
    customEnd
  );

  const refYear = end.getUTCFullYear();
  const yearStart = new Date(Date.UTC(refYear, 0, 1, 0, 0, 0, 0));
  const yearEnd = new Date(Date.UTC(refYear, 11, 31, 23, 59, 59, 999));

  const [
    accounts,
    periodTransactions,
    prevTransactions,
    cardInstallmentsInPeriod,
    prevCardInstallments,
    openStatements,
    investments,
    activeDebts,
    yearTransactions,
    yearCardInstallments,
  ] = await Promise.all([
    prisma.account.findMany({ where: { userId, isArchived: false } }),
    prisma.transaction.findMany({
      where: { userId, occurredAt: { gte: start, lte: end } },
      include: { category: true },
    }),
    prisma.transaction.findMany({
      where: { userId, occurredAt: { gte: prevStart, lte: prevEnd } },
    }),
    prisma.creditCardInstallment.findMany({
      where: {
        purchase: { creditCard: { userId } },
        statement: { dueDate: { gte: start, lte: end } },
      },
      include: { purchase: { include: { category: true } } },
    }),
    prisma.creditCardInstallment.findMany({
      where: {
        purchase: { creditCard: { userId } },
        statement: { dueDate: { gte: prevStart, lte: prevEnd } },
      },
    }),
    prisma.creditCardStatement.findMany({
      where: { creditCard: { userId }, status: { not: "PAID" } },
    }),
    prisma.investment.findMany({ where: { userId } }),
    prisma.debt.findMany({ where: { userId, status: "ACTIVE" } }),
    prisma.transaction.findMany({
      where: {
        userId,
        occurredAt: { gte: yearStart, lte: yearEnd },
        status: { in: ["PAID", "RECEIVED"] },
        type: { in: ["INCOME", "EXPENSE"] },
      },
      select: { amountCents: true, type: true, occurredAt: true },
    }),
    prisma.creditCardInstallment.findMany({
      where: {
        purchase: { creditCard: { userId } },
        statement: { referenceYear: refYear },
      },
      include: { statement: { select: { referenceMonth: true } } },
    }),
  ]);

  const creditCardExpensesInPeriodCents = cardInstallmentsInPeriod.reduce(
    (sum, item) => sum + item.amountCents,
    0n
  );
  const prevCreditCardExpensesCents = prevCardInstallments.reduce(
    (sum, item) => sum + item.amountCents,
    0n
  );

  const unpaidCreditCardTotalCents = openStatements.reduce((sum, st) => {
    const remaining = st.totalCents - st.paidCents;
    return sum + (remaining > 0n ? remaining : 0n);
  }, 0n);

  const totalInvestedCents = investments.reduce(
    (sum, inv) => sum + inv.currentValueCents,
    0n
  );
  const totalDebtRemainingCents = activeDebts.reduce(
    (sum, debt) => sum + debt.remainingBalanceCents,
    0n
  );

  const snapshot = computeConsolidatedSnapshot({
    accountBalancesCents: accounts.map((a) => a.currentBalanceCents),
    settledTransactionsInPeriod: periodTransactions.map((t) => ({
      accountId: t.accountId,
      amountCents: t.amountCents,
      type: t.type as LedgerTransactionType,
      status: t.status as LedgerTransactionStatus,
    })),
    creditCardExpensesInPeriodCents,
    totalInvestedCents,
    totalDebtRemainingCents,
    unpaidCreditCardTotalCents,
  });

  const previousSnapshot = computeConsolidatedSnapshot({
    accountBalancesCents: accounts.map((a) => a.currentBalanceCents),
    settledTransactionsInPeriod: prevTransactions.map((t) => ({
      accountId: t.accountId,
      amountCents: t.amountCents,
      type: t.type as LedgerTransactionType,
      status: t.status as LedgerTransactionStatus,
    })),
    creditCardExpensesInPeriodCents: prevCreditCardExpensesCents,
    totalInvestedCents,
    totalDebtRemainingCents,
    unpaidCreditCardTotalCents,
  });

  let accountsPayableCents = 0n;
  let accountsReceivableCents = 0n;
  const expensesByCategoryMap = new Map<
    string,
    { categoryId: string; name: string; color: string; amountCents: bigint }
  >();

  for (const tx of periodTransactions) {
    if (tx.type === "EXPENSE" && (tx.status === "PENDING" || tx.status === "OVERDUE")) {
      accountsPayableCents += tx.amountCents;
    }
    if (tx.type === "INCOME" && (tx.status === "PENDING" || tx.status === "OVERDUE")) {
      accountsReceivableCents += tx.amountCents;
    }
    if (tx.type === "EXPENSE" && tx.status === "PAID") {
      const key = tx.categoryId ?? "uncategorized";
      const current = expensesByCategoryMap.get(key) ?? {
        categoryId: key,
        name: tx.category?.name ?? "Sem categoria",
        color: tx.category?.color ?? "#64748B",
        amountCents: 0n,
      };
      current.amountCents += tx.amountCents;
      expensesByCategoryMap.set(key, current);
    }
  }

  for (const inst of cardInstallmentsInPeriod) {
    const key = inst.purchase.categoryId ?? "uncategorized";
    const current = expensesByCategoryMap.get(key) ?? {
      categoryId: key,
      name: inst.purchase.category?.name ?? "Sem categoria",
      color: inst.purchase.category?.color ?? "#64748B",
      amountCents: 0n,
    };
    current.amountCents += inst.amountCents;
    expensesByCategoryMap.set(key, current);
  }

  // Serie mensal real do ano (12 meses)
  const monthlyBuckets = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    label: MONTH_LABELS[i],
    incomeCents: 0n,
    expenseCents: 0n,
  }));

  for (const tx of yearTransactions) {
    const idx = tx.occurredAt.getUTCMonth();
    if (tx.type === "INCOME") monthlyBuckets[idx].incomeCents += tx.amountCents;
    if (tx.type === "EXPENSE") monthlyBuckets[idx].expenseCents += tx.amountCents;
  }

  for (const inst of yearCardInstallments) {
    const idx = inst.statement.referenceMonth - 1;
    if (idx >= 0 && idx < 12) {
      monthlyBuckets[idx].expenseCents += inst.amountCents;
    }
  }

  let runningBalance = accounts.reduce((s, a) => s + a.initialBalanceCents, 0n);
  const monthlySeries = monthlyBuckets.map((b) => {
    const netCents = b.incomeCents - b.expenseCents;
    runningBalance += netCents;
    return {
      month: b.month,
      label: b.label,
      incomeCents: b.incomeCents,
      expenseCents: b.expenseCents,
      netCents,
      cumulativeBalanceCents: runningBalance,
      estimatedNetWorthCents: runningBalance + totalInvestedCents - totalDebtRemainingCents,
    };
  });

  return {
    period: { type: period, start, end },
    kpis: {
      totalAvailableBalanceCents: snapshot.totalAvailableBalanceCents,
      totalIncomeCents: snapshot.totalIncomeCents,
      totalExpenseCents: snapshot.totalExpenseCents,
      monthlyBalanceCents: snapshot.monthlyBalanceCents,
      accountsPayableCents,
      accountsReceivableCents,
      expectedExpenseCents: snapshot.totalExpenseCents + accountsPayableCents,
      expectedIncomeCents: snapshot.totalIncomeCents + accountsReceivableCents,
      totalInvestedCents,
      totalDebtRemainingCents,
      unpaidCreditCardTotalCents,
      netWorthCents: snapshot.netWorthCents,
    },
    comparison: {
      previousIncomeCents: previousSnapshot.totalIncomeCents,
      previousExpenseCents: previousSnapshot.totalExpenseCents,
      previousBalanceCents: previousSnapshot.monthlyBalanceCents,
    },
    charts: {
      expensesByCategory: Array.from(expensesByCategoryMap.values()).sort((a, b) =>
        a.amountCents < b.amountCents ? 1 : -1
      ),
      accountDistribution: accounts.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        color: a.color,
        balanceCents: a.currentBalanceCents,
      })),
      monthlySeries,
    },
  };
}