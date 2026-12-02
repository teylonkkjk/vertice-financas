import { prisma } from "@/lib/db";
import { AppError } from "@/lib/http";
import { percentageBps } from "@/domain/finance/money";

export async function listInvestments(userId: string) {
  const items = await prisma.investment.findMany({
    where: { userId },
    include: {
      contributions: { orderBy: { occurredAt: "desc" } },
    },
    orderBy: { currentValueCents: "desc" },
  });

  let totalInvestedCents = 0n;
  let totalCurrentCents = 0n;
  const byTypeMap = new Map<string, bigint>();

  const enriched = items.map((inv) => {
    totalInvestedCents += inv.investedCents;
    totalCurrentCents += inv.currentValueCents;
    byTypeMap.set(inv.type, (byTypeMap.get(inv.type) ?? 0n) + inv.currentValueCents);

    const gainLossCents = inv.currentValueCents - inv.investedCents;
    const gainLossBps =
      inv.investedCents > 0n ? percentageBps(gainLossCents, inv.investedCents) : 0;

    return {
      ...inv,
      quantity: inv.quantity.toString(),
      gainLossCents,
      gainLossBps,
    };
  });

  const totalGainLossCents = totalCurrentCents - totalInvestedCents;

  return {
    investments: enriched,
    summary: {
      totalInvestedCents,
      totalCurrentCents,
      totalGainLossCents,
      totalGainLossBps:
        totalInvestedCents > 0n
          ? percentageBps(totalGainLossCents, totalInvestedCents)
          : 0,
      distributionByType: Array.from(byTypeMap.entries()).map(([type, amountCents]) => ({
        type,
        amountCents,
        shareBps: totalCurrentCents > 0n ? percentageBps(amountCents, totalCurrentCents) : 0,
      })),
    },
  };
}

export async function createInvestment(
  userId: string,
  input: {
    name: string;
    type: string;
    institution: string;
    investedCents: bigint;
    currentValueCents?: bigint;
    quantity: number;
    appliedAt: Date;
    reportedYieldBps?: number | null;
    notes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const investment = await tx.investment.create({
      data: {
        userId,
        name: input.name,
        type: input.type,
        institution: input.institution,
        investedCents: input.investedCents,
        currentValueCents: input.currentValueCents ?? input.investedCents,
        quantity: input.quantity,
        appliedAt: input.appliedAt,
        reportedYieldBps: input.reportedYieldBps ?? null,
        notes: input.notes ?? null,
      },
    });

    await tx.investmentContribution.create({
      data: {
        investmentId: investment.id,
        amountCents: input.investedCents,
        quantity: input.quantity,
        occurredAt: input.appliedAt,
        notes: "Aporte inicial",
      },
    });

    return investment;
  });
}

export async function updateInvestment(
  userId: string,
  investmentId: string,
  input: {
    name?: string;
    institution?: string;
    currentValueCents?: bigint;
    quantity?: number;
    reportedYieldBps?: number | null;
    notes?: string | null;
  }
) {
  const existing = await prisma.investment.findFirst({
    where: { id: investmentId, userId },
  });
  if (!existing) {
    throw new AppError("Investimento nao encontrado.", 404, "NOT_FOUND");
  }

  return prisma.investment.update({
    where: { id: existing.id },
    data: {
      ...input,
      ...(input.currentValueCents !== undefined
        ? { lastManualUpdateAt: new Date() }
        : {}),
    },
  });
}

export async function addInvestmentContribution(
  userId: string,
  investmentId: string,
  input: {
    amountCents: bigint;
    quantity: number;
    occurredAt: Date;
    notes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const inv = await tx.investment.findFirst({
      where: { id: investmentId, userId },
    });
    if (!inv) {
      throw new AppError("Investimento nao encontrado.", 404, "NOT_FOUND");
    }

    const nextInvested = inv.investedCents + input.amountCents;
    const nextCurrent = inv.currentValueCents + input.amountCents;
    if (nextCurrent < 0n) {
      throw new AppError("Resgate superior ao saldo atual do ativo.", 400, "INSUFFICIENT_ASSET");
    }

    const contribution = await tx.investmentContribution.create({
      data: {
        investmentId: inv.id,
        amountCents: input.amountCents,
        quantity: input.quantity,
        occurredAt: input.occurredAt,
        notes: input.notes ?? null,
      },
    });

    const updated = await tx.investment.update({
      where: { id: inv.id },
      data: {
        investedCents: nextInvested > 0n ? nextInvested : 0n,
        currentValueCents: nextCurrent,
        quantity: Number(inv.quantity) + input.quantity,
        lastManualUpdateAt: new Date(),
      },
    });

    return { investment: updated, contribution };
  });
}

export async function deleteInvestment(userId: string, investmentId: string) {
  const existing = await prisma.investment.findFirst({
    where: { id: investmentId, userId },
  });
  if (!existing) {
    throw new AppError("Investimento nao encontrado.", 404, "NOT_FOUND");
  }
  await prisma.investment.delete({ where: { id: existing.id } });
  return { deletedId: existing.id };
}