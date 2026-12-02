import { prisma } from "@/lib/db";
import { formatCentsToBRL, percentageBps } from "@/domain/finance/money";
import { listBudgetsWithUsage } from "./budget.service";

export async function getFinancialIntelligence(userId: string, referenceDate = new Date()) {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth() + 1;

  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

  const currentMonthStart = new Date(Date.UTC(year, month - 1, 1));
  const currentMonthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

  const prevMonthDate = new Date(Date.UTC(year, month - 2, 1));
  const prevMonthStart = new Date(
    Date.UTC(prevMonthDate.getUTCFullYear(), prevMonthDate.getUTCMonth(), 1)
  );
  const prevMonthEnd = new Date(
    Date.UTC(prevMonthDate.getUTCFullYear(), prevMonthDate.getUTCMonth() + 1, 0, 23, 59, 59, 999)
  );

  const [
    yearTransactions,
    yearCardInstallments,
    budgets,
    accounts,
    investments,
    debts,
    openStatements,
  ] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        occurredAt: { gte: yearStart, lte: yearEnd },
        status: { in: ["PAID", "RECEIVED"] },
      },
      include: { category: true },
    }),
    prisma.creditCardInstallment.findMany({
      where: {
        purchase: { creditCard: { userId } },
        statement: { referenceYear: year },
      },
      include: {
        statement: true,
        purchase: { include: { category: true } },
      },
    }),
    listBudgetsWithUsage(userId, year, month),
    prisma.account.findMany({ where: { userId, isArchived: false } }),
    prisma.investment.findMany({ where: { userId } }),
    prisma.debt.findMany({ where: { userId, status: "ACTIVE" } }),
    prisma.creditCardStatement.findMany({
      where: { creditCard: { userId }, status: { not: "PAID" } },
    }),
  ]);

  const monthlySpend = new Map<number, bigint>();
  const currentCatSpend = new Map<string, { name: string; amountCents: bigint }>();
  const prevCatSpend = new Map<string, { name: string; amountCents: bigint }>();

  let currentIncomeCents = 0n;
  let currentExpenseCents = 0n;

  for (const tx of yearTransactions) {
    const txMonth = tx.occurredAt.getUTCMonth() + 1;
    if (tx.type === "EXPENSE" && tx.status === "PAID") {
      monthlySpend.set(txMonth, (monthlySpend.get(txMonth) ?? 0n) + tx.amountCents);
      const catKey = tx.categoryId ?? "uncategorized";
      const catName = tx.category?.name ?? "Sem categoria";

      if (tx.occurredAt >= currentMonthStart && tx.occurredAt <= currentMonthEnd) {
        currentExpenseCents += tx.amountCents;
        const entry = currentCatSpend.get(catKey) ?? { name: catName, amountCents: 0n };
        entry.amountCents += tx.amountCents;
        currentCatSpend.set(catKey, entry);
      } else if (tx.occurredAt >= prevMonthStart && tx.occurredAt <= prevMonthEnd) {
        const entry = prevCatSpend.get(catKey) ?? { name: catName, amountCents: 0n };
        entry.amountCents += tx.amountCents;
        prevCatSpend.set(catKey, entry);
      }
    } else if (
      tx.type === "INCOME" &&
      tx.status === "RECEIVED" &&
      tx.occurredAt >= currentMonthStart &&
      tx.occurredAt <= currentMonthEnd
    ) {
      currentIncomeCents += tx.amountCents;
    }
  }

  for (const inst of yearCardInstallments) {
    const stMonth = inst.statement.referenceMonth;
    monthlySpend.set(stMonth, (monthlySpend.get(stMonth) ?? 0n) + inst.amountCents);
    const catKey = inst.purchase.categoryId ?? "uncategorized";
    const catName = inst.purchase.category?.name ?? "Sem categoria";

    if (stMonth === month) {
      currentExpenseCents += inst.amountCents;
      const entry = currentCatSpend.get(catKey) ?? { name: catName, amountCents: 0n };
      entry.amountCents += inst.amountCents;
      currentCatSpend.set(catKey, entry);
    } else if (
      inst.statement.referenceYear === prevMonthDate.getUTCFullYear() &&
      stMonth === prevMonthDate.getUTCMonth() + 1
    ) {
      const entry = prevCatSpend.get(catKey) ?? { name: catName, amountCents: 0n };
      entry.amountCents += inst.amountCents;
      prevCatSpend.set(catKey, entry);
    }
  }

  const sortedCategories = Array.from(currentCatSpend.entries())
    .map(([categoryId, data]) => ({ categoryId, ...data }))
    .sort((a, b) => (a.amountCents < b.amountCents ? 1 : -1));

  const topCategory = sortedCategories[0] ?? null;

  let highestSpendMonth: { month: number; year: number; amountCents: bigint } | null = null;
  for (const [m, amountCents] of monthlySpend.entries()) {
    if (!highestSpendMonth || amountCents > highestSpendMonth.amountCents) {
      highestSpendMonth = { month: m, year, amountCents };
    }
  }

  const increasedCategories = sortedCategories
    .map((curr) => {
      const prev = prevCatSpend.get(curr.categoryId)?.amountCents ?? 0n;
      const deltaCents = curr.amountCents - prev;
      return {
        categoryId: curr.categoryId,
        name: curr.name,
        currentCents: curr.amountCents,
        previousCents: prev,
        deltaCents,
      };
    })
    .filter((item) => item.deltaCents > 0n)
    .sort((a, b) => (a.deltaCents < b.deltaCents ? 1 : -1))
    .slice(0, 5);

  const monthlySavingsCents = currentIncomeCents - currentExpenseCents;
  const savingsRateBps =
    currentIncomeCents > 0n ? percentageBps(monthlySavingsCents, currentIncomeCents) : 0;

  const totalBudgetLimitCents = budgets.reduce((s, b) => s + b.limitCents, 0n);
  const totalBudgetSpentCents = budgets.reduce((s, b) => s + b.spentCents, 0n);
  const budgetCommitmentBps =
    totalBudgetLimitCents > 0n
      ? percentageBps(totalBudgetSpentCents, totalBudgetLimitCents)
      : 0;

  const netWorthCents =
    accounts.reduce((s, a) => s + a.currentBalanceCents, 0n) +
    investments.reduce((s, i) => s + i.currentValueCents, 0n) -
    debts.reduce((s, d) => s + d.remainingBalanceCents, 0n) -
    openStatements.reduce((s, st) => {
      const rem = st.totalCents - st.paidCents;
      return s + (rem > 0n ? rem : 0n);
    }, 0n);

  // Simulacao concreta de economia: reduzir 15% nas 3 maiores categorias
  const savingsSimulations = sortedCategories.slice(0, 3).map((cat) => {
    const monthlySavingCents = (cat.amountCents * 15n) / 100n;
    return {
      categoryName: cat.name,
      currentMonthlyCents: cat.amountCents,
      reductionPercent: 15,
      estimatedMonthlySavingCents: monthlySavingCents,
      estimatedYearlySavingCents: monthlySavingCents * 12n,
    };
  });

  const insights: string[] = [];
  if (topCategory) {
    insights.push(
      `Sua maior categoria de gasto neste mes e ${topCategory.name}, somando ${formatCentsToBRL(topCategory.amountCents)}.`
    );
  }
  if (currentIncomeCents > 0n) {
    const pct = (savingsRateBps / 100).toFixed(1).replace(".", ",");
    insights.push(
      monthlySavingsCents >= 0n
        ? `Sua taxa de poupanca atual e de ${pct}% (${formatCentsToBRL(monthlySavingsCents)} economizados no mes).`
        : `Suas despesas superaram as receitas em ${formatCentsToBRL(-monthlySavingsCents)} neste mes.`
    );
  }
  if (increasedCategories[0]) {
    insights.push(
      `${increasedCategories[0].name} teve o maior aumento em relacao ao mes anterior (+${formatCentsToBRL(increasedCategories[0].deltaCents)}).`
    );
  }
  if (totalBudgetLimitCents > 0n) {
    const pct = (budgetCommitmentBps / 100).toFixed(1).replace(".", ",");
    insights.push(`Voce ja comprometeu ${pct}% do orcamento mensal total planejado.`);
  }

  return {
    referencePeriod: { year, month },
    metrics: {
      currentIncomeCents,
      currentExpenseCents,
      monthlySavingsCents,
      savingsRateBps,
      budgetCommitmentBps,
      netWorthCents,
    },
    topCategory,
    highestSpendMonth,
    increasedCategories,
    savingsSimulations,
    insights,
    aiIntegration: {
      configured: Boolean(process.env.AI_PROVIDER_API_KEY),
      note: process.env.AI_PROVIDER_API_KEY
        ? "Chave de IA configurada no servidor."
        : "Analise executada com motor deterministico local. Configure AI_PROVIDER_API_KEY no .env para habilitar recomendacoes por LLM no backend.",
    },
  };
}