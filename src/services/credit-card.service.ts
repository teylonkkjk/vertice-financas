import { prisma } from "@/lib/db";
import { AppError } from "@/lib/http";
import {
  advanceStatementReference,
  calculateAvailableCreditLimit,
  resolveStatementReference,
} from "@/domain/finance/credit-card";
import { splitInstallments } from "@/domain/finance/installments";
import { checkAndNotifyBudgetThresholds } from "./budget.service";

function buildSafeUtcDate(year: number, month1To12: number, day: number): Date {
  const lastDay = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  return new Date(Date.UTC(year, month1To12 - 1, Math.min(day, lastDay)));
}

export async function createCreditCard(
  userId: string,
  input: {
    name: string;
    institution: string;
    brand: string;
    color: string;
    limitCents: bigint;
    closingDay: number;
    dueDay: number;
  }
) {
  return prisma.creditCard.create({
    data: {
      userId,
      ...input,
    },
  });
}

export async function listCreditCardsWithLimits(userId: string) {
  const cards = await prisma.creditCard.findMany({
    where: { userId, isArchived: false },
    include: {
      statements: {
        orderBy: [{ referenceYear: "desc" }, { referenceMonth: "desc" }],
        include: {
          installments: {
            include: {
              purchase: { include: { category: true } },
            },
          },
        },
      },
      purchases: {
        orderBy: { purchasedAt: "desc" },
        include: {
          category: true,
          installments: {
            orderBy: { installmentNumber: "asc" },
            include: {
              statement: {
                select: {
                  id: true,
                  referenceYear: true,
                  referenceMonth: true,
                  dueDate: true,
                  status: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return cards.map((card) => {
    let unpaidTotalCents = 0n;
    let partialPaymentsCents = 0n;

    for (const st of card.statements) {
      if (st.status !== "PAID") {
        unpaidTotalCents += st.totalCents;
        partialPaymentsCents += st.paidCents;
      }
    }

    const availableLimitCents = calculateAvailableCreditLimit(
      card.limitCents,
      unpaidTotalCents,
      partialPaymentsCents
    );

    return {
      ...card,
      committedLimitCents: card.limitCents - availableLimitCents,
      availableLimitCents,
    };
  });
}

export async function registerCardPurchase(
  userId: string,
  creditCardId: string,
  input: {
    categoryId?: string | null;
    description: string;
    totalAmountCents: bigint;
    installmentsCount: number;
    purchasedAt: Date;
    notes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const card = await tx.creditCard.findFirst({
      where: { id: creditCardId, userId, isArchived: false },
    });
    if (!card) {
      throw new AppError("Cartao de credito nao encontrado.", 404, "CARD_NOT_FOUND");
    }

    if (input.categoryId) {
      const cat = await tx.category.findFirst({
        where: { id: input.categoryId, userId },
      });
      if (!cat) {
        throw new AppError("Categoria nao encontrada.", 404, "CATEGORY_NOT_FOUND");
      }
    }

    const purchase = await tx.creditCardPurchase.create({
      data: {
        creditCardId: card.id,
        categoryId: input.categoryId ?? null,
        description: input.description,
        totalAmountCents: input.totalAmountCents,
        installmentsCount: input.installmentsCount,
        purchasedAt: input.purchasedAt,
        notes: input.notes ?? null,
      },
    });

    const firstRef = resolveStatementReference(input.purchasedAt, card.closingDay);
    const parts = splitInstallments(
      input.totalAmountCents,
      input.installmentsCount,
      input.purchasedAt
    );

    const createdInstallments = [];

    for (const part of parts) {
      const ref = advanceStatementReference(firstRef, part.installmentNumber - 1);
      const closingDate = buildSafeUtcDate(
        ref.referenceYear,
        ref.referenceMonth,
        card.closingDay
      );
      const dueRef =
        card.dueDay < card.closingDay
          ? advanceStatementReference(ref, 1)
          : ref;
      const dueDate = buildSafeUtcDate(
        dueRef.referenceYear,
        dueRef.referenceMonth,
        card.dueDay
      );

      const statement = await tx.creditCardStatement.upsert({
        where: {
          creditCardId_referenceYear_referenceMonth: {
            creditCardId: card.id,
            referenceYear: ref.referenceYear,
            referenceMonth: ref.referenceMonth,
          },
        },
        create: {
          creditCardId: card.id,
          referenceYear: ref.referenceYear,
          referenceMonth: ref.referenceMonth,
          closingDate,
          dueDate,
          totalCents: part.amountCents,
          status: "OPEN",
        },
        update: {
          totalCents: { increment: part.amountCents },
        },
      });

      const inst = await tx.creditCardInstallment.create({
        data: {
          purchaseId: purchase.id,
          statementId: statement.id,
          installmentNumber: part.installmentNumber,
          amountCents: part.amountCents,
        },
      });
      createdInstallments.push(inst);
    }

    if (input.categoryId) {
      const firstStatementDate = buildSafeUtcDate(
        firstRef.referenceYear,
        firstRef.referenceMonth,
        1
      );
      await checkAndNotifyBudgetThresholds(tx, {
        userId,
        categoryId: input.categoryId,
        referenceDate: firstStatementDate,
      });
    }

    return { purchase, installments: createdInstallments };
  });
}

export async function payCardStatement(
  userId: string,
  statementId: string,
  input: {
    accountId: string;
    amountCents: bigint;
    paidAt: Date;
    notes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const statement = await tx.creditCardStatement.findFirst({
      where: { id: statementId, creditCard: { userId } },
      include: { creditCard: true },
    });
    if (!statement) {
      throw new AppError("Fatura nao encontrada.", 404, "STATEMENT_NOT_FOUND");
    }

    const account = await tx.account.findFirst({
      where: { id: input.accountId, userId, isArchived: false },
    });
    if (!account) {
      throw new AppError("Conta bancaria nao encontrada.", 404, "ACCOUNT_NOT_FOUND");
    }

    const remaining = statement.totalCents - statement.paidCents;
    if (remaining <= 0n) {
      throw new AppError("Esta fatura ja esta quitada.", 400, "ALREADY_PAID");
    }
    if (input.amountCents > remaining) {
      throw new AppError(
        "O valor do pagamento excede o saldo em aberto da fatura.",
        400,
        "OVERPAYMENT"
      );
    }

    const monthLabel = String(statement.referenceMonth).padStart(2, "0");
    const paymentTx = await tx.transaction.create({
      data: {
        userId,
        accountId: account.id,
        description: `Pagamento fatura ${statement.creditCard.name} (${monthLabel}/${statement.referenceYear})`,
        amountCents: input.amountCents,
        type: "CARD_PAYMENT",
        status: "PAID",
        paymentMethod: "TRANSFER",
        occurredAt: input.paidAt,
        paidAt: input.paidAt,
        statementId: statement.id,
        notes: input.notes ?? null,
      },
    });

    await tx.account.update({
      where: { id: account.id },
      data: { currentBalanceCents: { decrement: input.amountCents } },
    });

    const nextPaidCents = statement.paidCents + input.amountCents;
    const nextStatus =
      nextPaidCents >= statement.totalCents ? "PAID" : "PARTIALLY_PAID";

    const updatedStatement = await tx.creditCardStatement.update({
      where: { id: statement.id },
      data: {
        paidCents: nextPaidCents,
        status: nextStatus,
      },
    });

    return { statement: updatedStatement, paymentTransaction: paymentTx };
  });
}

export async function updateCreditCard(
  userId: string,
  cardId: string,
  input: {
    name?: string;
    institution?: string;
    brand?: string;
    color?: string;
    limitCents?: bigint;
    closingDay?: number;
    dueDay?: number;
    isArchived?: boolean;
  }
) {
  const card = await prisma.creditCard.findFirst({ where: { id: cardId, userId } });
  if (!card) {
    throw new AppError("Cartao de credito nao encontrado.", 404, "CARD_NOT_FOUND");
  }
  return prisma.creditCard.update({ where: { id: card.id }, data: input });
}

export async function archiveOrDeleteCreditCard(userId: string, cardId: string) {
  const card = await prisma.creditCard.findFirst({
    where: { id: cardId, userId },
    include: { _count: { select: { purchases: true, statements: true } } },
  });
  if (!card) {
    throw new AppError("Cartao de credito nao encontrado.", 404, "CARD_NOT_FOUND");
  }
  if (card._count.purchases > 0 || card._count.statements > 0) {
    await prisma.creditCard.update({ where: { id: card.id }, data: { isArchived: true } });
    return { archived: true, deleted: false };
  }
  await prisma.creditCard.delete({ where: { id: card.id } });
  return { archived: false, deleted: true };
}