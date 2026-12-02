import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { evaluateBudget } from "@/domain/finance/budget";
import { formatCentsToBRL } from "@/domain/finance/money";
import { AppError } from "@/lib/http";

export async function upsertBudget(
  userId: string,
  input: { categoryId: string; year: number; month: number; limitCents: bigint }
) {
  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, userId, type: "EXPENSE" },
  });
  if (!category) {
    throw new AppError("Categoria de despesa nao encontrada.", 404, "CATEGORY_NOT_FOUND");
  }

  return prisma.budget.upsert({
    where: {
      userId_categoryId_year_month: {
        userId,
        categoryId: input.categoryId,
        year: input.year,
        month: input.month,
      },
    },
    create: {
      userId,
      categoryId: input.categoryId,
      year: input.year,
      month: input.month,
      limitCents: input.limitCents,
    },
    update: {
      limitCents: input.limitCents,
    },
    include: { category: true },
  });
}

export async function checkAndNotifyBudgetThresholds(
  tx: Prisma.TransactionClient,
  params: { userId: string; categoryId: string; referenceDate: Date }
): Promise<void> {
  const year = params.referenceDate.getUTCFullYear();
  const month = params.referenceDate.getUTCMonth() + 1;

  const budget = await tx.budget.findUnique({
    where: {
      userId_categoryId_year_month: {
        userId: params.userId,
        categoryId: params.categoryId,
        year,
        month,
      },
    },
    include: { category: true },
  });

  if (!budget) return;

  const periodStart = new Date(Date.UTC(year, month - 1, 1));
  const periodEnd = new Date(Date.UTC(year, month, 1));

  const directExpenses = await tx.transaction.findMany({
    where: {
      userId: params.userId,
      categoryId: params.categoryId,
      type: "EXPENSE",
      status: { in: ["PAID", "PENDING", "OVERDUE"] },
      occurredAt: { gte: periodStart, lt: periodEnd },
    },
    select: { amountCents: true },
  });

  const cardInstallments = await tx.creditCardInstallment.findMany({
    where: {
      purchase: {
        categoryId: params.categoryId,
        creditCard: { userId: params.userId },
      },
      statement: {
        referenceYear: year,
        referenceMonth: month,
      },
    },
    select: { amountCents: true },
  });

  const spentCents =
    directExpenses.reduce((acc, item) => acc + item.amountCents, 0n) +
    cardInstallments.reduce((acc, item) => acc + item.amountCents, 0n);

  const evaluation = evaluateBudget(spentCents, budget.limitCents);

  const alertMap: Array<{
    threshold: 50 | 75 | 90 | 100;
    flag: "alerted50" | "alerted75" | "alerted90" | "alerted100";
  }> = [
    { threshold: 50, flag: "alerted50" },
    { threshold: 75, flag: "alerted75" },
    { threshold: 90, flag: "alerted90" },
    { threshold: 100, flag: "alerted100" },
  ];

  const updateFlags: Record<string, boolean> = {};
  const notificationsToCreate: Array<{
    userId: string;
    type: string;
    title: string;
    message: string;
    entityType: string;
    entityId: string;
  }> = [];

  for (const item of alertMap) {
    if (
      evaluation.triggeredThresholds.includes(item.threshold) &&
      !budget[item.flag]
    ) {
      updateFlags[item.flag] = true;
      notificationsToCreate.push({
        userId: params.userId,
        type: "BUDGET_THRESHOLD",
        title: `Orcamento de ${budget.category.name} atingiu ${item.threshold}%`,
        message: `Voce ja consumiu ${formatCentsToBRL(spentCents)} de ${formatCentsToBRL(budget.limitCents)} (${evaluation.consumedPercent}%).`,
        entityType: "Budget",
        entityId: budget.id,
      });
    }
  }

  if (notificationsToCreate.length > 0) {
    await tx.budget.update({
      where: { id: budget.id },
      data: updateFlags,
    });
    await tx.notification.createMany({ data: notificationsToCreate });
  }
}

export async function listBudgetsWithUsage(userId: string, year: number, month: number) {
  const budgets = await prisma.budget.findMany({
    where: { userId, year, month },
    include: { category: true },
    orderBy: { category: { name: "asc" } },
  });

  const periodStart = new Date(Date.UTC(year, month - 1, 1));
  const periodEnd = new Date(Date.UTC(year, month, 1));

  const [directExpenses, cardInstallments] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        type: "EXPENSE",
        status: { in: ["PAID", "PENDING", "OVERDUE"] },
        categoryId: { not: null },
        occurredAt: { gte: periodStart, lt: periodEnd },
      },
      select: { categoryId: true, amountCents: true },
    }),
    prisma.creditCardInstallment.findMany({
      where: {
        purchase: {
          categoryId: { not: null },
          creditCard: { userId },
        },
        statement: { referenceYear: year, referenceMonth: month },
      },
      select: { amountCents: true, purchase: { select: { categoryId: true } } },
    }),
  ]);

  const spentByCategory = new Map<string, bigint>();
  for (const tx of directExpenses) {
    if (!tx.categoryId) continue;
    spentByCategory.set(
      tx.categoryId,
      (spentByCategory.get(tx.categoryId) ?? 0n) + tx.amountCents
    );
  }
  for (const inst of cardInstallments) {
    const catId = inst.purchase.categoryId;
    if (!catId) continue;
    spentByCategory.set(catId, (spentByCategory.get(catId) ?? 0n) + inst.amountCents);
  }

  return budgets.map((b) => {
    const spentCents = spentByCategory.get(b.categoryId) ?? 0n;
    const evaluation = evaluateBudget(spentCents, b.limitCents);
    return {
      ...b,
      spentCents,
      remainingCents: evaluation.remainingCents,
      consumedPercent: evaluation.consumedPercent,
      isExceeded: evaluation.isExceeded,
    };
  });
}