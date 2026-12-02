import { prisma } from "@/lib/db";
import { AppError } from "@/lib/http";
import { simulateDebtPayoff } from "@/domain/finance/debt";

export async function listDebts(userId: string) {
  const debts = await prisma.debt.findMany({
    where: { userId },
    include: {
      payments: { orderBy: { paidAt: "desc" } },
    },
    orderBy: [{ status: "asc" }, { remainingBalanceCents: "desc" }],
  });

  let totalOriginalCents = 0n;
  let totalPaidCents = 0n;
  let totalRemainingCents = 0n;
  let estimatedTotalInterestCents = 0n;

  const enriched = debts.map((debt) => {
    totalOriginalCents += debt.originalAmountCents;
    totalRemainingCents += debt.remainingBalanceCents;
    const paidSum = debt.payments.reduce((s, p) => s + p.amountCents, 0n);
    totalPaidCents += paidSum;

    const totalScheduledCents =
      debt.installmentAmountCents * BigInt(debt.totalInstallments);
    const estInterest =
      totalScheduledCents > debt.originalAmountCents
        ? totalScheduledCents - debt.originalAmountCents
        : 0n;
    estimatedTotalInterestCents += estInterest;

    const remainingInstallments =
      debt.remainingBalanceCents > 0n && debt.installmentAmountCents > 0n
        ? Number(
            (debt.remainingBalanceCents + debt.installmentAmountCents - 1n) /
              debt.installmentAmountCents
          )
        : 0;

    return {
      ...debt,
      totalPaidCents: paidSum,
      estimatedInterestCents: estInterest,
      remainingInstallments,
    };
  });

  return {
    debts: enriched,
    summary: {
      totalOriginalCents,
      totalPaidCents,
      totalRemainingCents,
      estimatedTotalInterestCents,
    },
  };
}

export async function createDebt(
  userId: string,
  input: {
    name: string;
    creditor: string;
    originalAmountCents: bigint;
    remainingBalanceCents?: bigint;
    monthlyInterestRateBps: number;
    totalInstallments: number;
    installmentAmountCents: bigint;
    firstDueDate: Date;
    notes?: string | null;
  }
) {
  const remaining = input.remainingBalanceCents ?? input.originalAmountCents;
  return prisma.debt.create({
    data: {
      userId,
      name: input.name,
      creditor: input.creditor,
      originalAmountCents: input.originalAmountCents,
      remainingBalanceCents: remaining,
      monthlyInterestRateBps: input.monthlyInterestRateBps,
      totalInstallments: input.totalInstallments,
      installmentAmountCents: input.installmentAmountCents,
      firstDueDate: input.firstDueDate,
      status: remaining === 0n ? "PAID_OFF" : "ACTIVE",
      notes: input.notes ?? null,
    },
  });
}

export async function recordDebtPayment(
  userId: string,
  debtId: string,
  input: {
    installmentNumber?: number | null;
    amountCents: bigint;
    principalCents: bigint;
    interestCents: bigint;
    paidAt: Date;
    notes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const debt = await tx.debt.findFirst({ where: { id: debtId, userId } });
    if (!debt) {
      throw new AppError("Divida nao encontrada.", 404, "NOT_FOUND");
    }

    const payment = await tx.debtPayment.create({
      data: {
        debtId: debt.id,
        installmentNumber: input.installmentNumber ?? null,
        amountCents: input.amountCents,
        principalCents: input.principalCents,
        interestCents: input.interestCents,
        paidAt: input.paidAt,
        notes: input.notes ?? null,
      },
    });

    const nextRemaining =
      debt.remainingBalanceCents > input.principalCents
        ? debt.remainingBalanceCents - input.principalCents
        : 0n;

    const updated = await tx.debt.update({
      where: { id: debt.id },
      data: {
        remainingBalanceCents: nextRemaining,
        status: nextRemaining === 0n ? "PAID_OFF" : "ACTIVE",
      },
    });

    return { debt: updated, payment };
  });
}

export async function simulateUserDebts(
  userId: string,
  extraMonthlyPaymentCents: bigint = 0n
) {
  const debts = await prisma.debt.findMany({
    where: { userId, status: "ACTIVE", remainingBalanceCents: { gt: 0n } },
  });

  const items = debts.map((d) => ({
    id: d.id,
    name: d.name,
    remainingBalanceCents: d.remainingBalanceCents,
    monthlyInterestRateBps: d.monthlyInterestRateBps,
    minimumPaymentCents: d.installmentAmountCents,
  }));

  const avalanche = simulateDebtPayoff(items, "AVALANCHE", extraMonthlyPaymentCents);
  const snowball = simulateDebtPayoff(items, "SNOWBALL", extraMonthlyPaymentCents);

  return {
    extraMonthlyPaymentCents,
    avalanche,
    snowball,
    interestSavedWithAvalancheCents:
      snowball.totalInterestCents - avalanche.totalInterestCents,
  };
}