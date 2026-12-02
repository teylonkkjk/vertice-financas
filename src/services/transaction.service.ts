import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/http";
import {
  accountBalanceDelta,
  type LedgerTransactionStatus,
  type LedgerTransactionType,
} from "@/domain/finance/ledger";
import { splitInstallments } from "@/domain/finance/installments";
import { checkAndNotifyBudgetThresholds } from "./budget.service";

export async function createTransaction(
  userId: string,
  input: {
    accountId: string;
    categoryId?: string | null;
    description: string;
    amountCents: bigint;
    type: "INCOME" | "EXPENSE";
    status?: "PENDING" | "PAID" | "RECEIVED" | "OVERDUE" | "CANCELLED";
    paymentMethod: string;
    occurredAt: Date;
    dueDate?: Date | null;
    paidAt?: Date | null;
    notes?: string | null;
    isRecurring: boolean;
    recurrenceFrequency?: string | null;
    installmentsCount: number;
    attachmentKey?: string | null;
    idempotencyKey?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const duplicate = await tx.transaction.findUnique({
        where: {
          userId_idempotencyKey: {
            userId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (duplicate) {
        return [duplicate];
      }
    }

    const account = await tx.account.findFirst({
      where: { id: input.accountId, userId, isArchived: false },
    });
    if (!account) {
      throw new AppError("Conta bancaria nao encontrada.", 404, "ACCOUNT_NOT_FOUND");
    }

    if (input.categoryId) {
      const category = await tx.category.findFirst({
        where: { id: input.categoryId, userId },
      });
      if (!category) {
        throw new AppError("Categoria nao encontrada.", 404, "CATEGORY_NOT_FOUND");
      }
    }

    const defaultStatus = input.type === "INCOME" ? "RECEIVED" : "PAID";
    const resolvedStatus = input.status ?? defaultStatus;

    const installments =
      input.installmentsCount > 1
        ? splitInstallments(
            input.amountCents,
            input.installmentsCount,
            input.dueDate ?? input.occurredAt
          )
        : [
            {
              installmentNumber: 1,
              amountCents: input.amountCents,
              dueDate: input.dueDate ?? input.occurredAt,
            },
          ];

    const installmentGroupId =
      input.installmentsCount > 1 ? crypto.randomUUID() : null;

    const created = [];
    let totalBalanceDelta = 0n;

    for (const part of installments) {
      const partStatus =
        input.installmentsCount > 1 && part.installmentNumber > 1
          ? "PENDING"
          : resolvedStatus;

      const isSettled = partStatus === "PAID" || partStatus === "RECEIVED";
      const description =
        input.installmentsCount > 1
          ? `${input.description} (${part.installmentNumber}/${input.installmentsCount})`
          : input.description;

      const row = await tx.transaction.create({
        data: {
          userId,
          accountId: account.id,
          categoryId: input.categoryId ?? null,
          description,
          amountCents: part.amountCents,
          type: input.type,
          status: partStatus,
          paymentMethod: input.paymentMethod,
          occurredAt:
            input.installmentsCount > 1 ? part.dueDate : input.occurredAt,
          dueDate: part.dueDate,
          paidAt: isSettled ? input.paidAt ?? input.occurredAt : null,
          notes: input.notes ?? null,
          attachmentKey: input.attachmentKey ?? null,
          isRecurring: input.isRecurring,
          recurrenceFrequency: input.isRecurring
            ? input.recurrenceFrequency ?? "MONTHLY"
            : null,
          installmentGroupId,
          installmentNumber:
            input.installmentsCount > 1 ? part.installmentNumber : null,
          installmentTotal:
            input.installmentsCount > 1 ? input.installmentsCount : null,
          idempotencyKey:
            part.installmentNumber === 1 ? input.idempotencyKey ?? null : null,
        },
        include: { account: true, category: true },
      });

      totalBalanceDelta += accountBalanceDelta({
        accountId: account.id,
        amountCents: row.amountCents,
        type: row.type as LedgerTransactionType,
        status: row.status as LedgerTransactionStatus,
      });

      created.push(row);
    }

    if (totalBalanceDelta !== 0n) {
      await tx.account.update({
        where: { id: account.id },
        data: { currentBalanceCents: { increment: totalBalanceDelta } },
      });
    }

    if (input.type === "EXPENSE" && input.categoryId) {
      await checkAndNotifyBudgetThresholds(tx, {
        userId,
        categoryId: input.categoryId,
        referenceDate: input.occurredAt,
      });
    }

    if (created[0]) {
      await tx.auditLog.create({
        data: {
          userId,
          action: "TRANSACTION_CREATED",
          entityType: "Transaction",
          entityId: created[0].id,
          metadata: JSON.stringify({
            description: input.description,
            amountCents: input.amountCents.toString(),
            type: input.type,
            status: resolvedStatus,
            installmentsCount: input.installmentsCount,
          }),
        },
      });
    }

    return created;
  });
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: {
    accountId?: string;
    categoryId?: string | null;
    description?: string;
    amountCents?: bigint;
    type?: "INCOME" | "EXPENSE";
    status?: "PENDING" | "PAID" | "RECEIVED" | "OVERDUE" | "CANCELLED";
    paymentMethod?: string;
    occurredAt?: Date;
    dueDate?: Date | null;
    paidAt?: Date | null;
    notes?: string | null;
    attachmentKey?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({
      where: { id: transactionId, userId },
    });
    if (!existing) {
      throw new AppError("Movimentacao nao encontrada.", 404, "NOT_FOUND");
    }
    if (existing.transferGroupId || existing.type === "CARD_PAYMENT") {
      throw new AppError(
        "Transferencias e pagamentos de fatura nao podem ser editados diretamente; exclua e lance novamente.",
        400,
        "IMMUTABLE_LEDGER_ENTRY"
      );
    }

    const nextAccountId = input.accountId ?? existing.accountId;
    if (input.accountId && input.accountId !== existing.accountId) {
      const targetAccount = await tx.account.findFirst({
        where: { id: input.accountId, userId, isArchived: false },
      });
      if (!targetAccount) {
        throw new AppError("Conta de destino nao encontrada.", 404, "ACCOUNT_NOT_FOUND");
      }
    }

    const oldDelta = accountBalanceDelta({
      accountId: existing.accountId,
      amountCents: existing.amountCents,
      type: existing.type as LedgerTransactionType,
      status: existing.status as LedgerTransactionStatus,
    });

    const nextType = (input.type ?? existing.type) as LedgerTransactionType;
    const nextStatus = (input.status ?? existing.status) as LedgerTransactionStatus;
    const nextAmount = input.amountCents ?? existing.amountCents;

    const newDelta = accountBalanceDelta({
      accountId: nextAccountId,
      amountCents: nextAmount,
      type: nextType,
      status: nextStatus,
    });

    const isSettledNow = nextStatus === "PAID" || nextStatus === "RECEIVED";

    const updated = await tx.transaction.update({
      where: { id: existing.id },
      data: {
        accountId: nextAccountId,
        categoryId:
          input.categoryId !== undefined ? input.categoryId : existing.categoryId,
        description: input.description ?? existing.description,
        amountCents: nextAmount,
        type: nextType,
        status: nextStatus,
        paymentMethod: input.paymentMethod ?? existing.paymentMethod,
        occurredAt: input.occurredAt ?? existing.occurredAt,
        dueDate: input.dueDate !== undefined ? input.dueDate : existing.dueDate,
        paidAt: isSettledNow
          ? input.paidAt ?? existing.paidAt ?? new Date()
          : null,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        attachmentKey:
          input.attachmentKey !== undefined
            ? input.attachmentKey
            : existing.attachmentKey,
      },
      include: { account: true, category: true },
    });

    if (existing.accountId === nextAccountId) {
      const diff = newDelta - oldDelta;
      if (diff !== 0n) {
        await tx.account.update({
          where: { id: nextAccountId },
          data: { currentBalanceCents: { increment: diff } },
        });
      }
    } else {
      if (oldDelta !== 0n) {
        await tx.account.update({
          where: { id: existing.accountId },
          data: { currentBalanceCents: { increment: -oldDelta } },
        });
      }
      if (newDelta !== 0n) {
        await tx.account.update({
          where: { id: nextAccountId },
          data: { currentBalanceCents: { increment: newDelta } },
        });
      }
    }

    if (updated.type === "EXPENSE" && updated.categoryId) {
      await checkAndNotifyBudgetThresholds(tx, {
        userId,
        categoryId: updated.categoryId,
        referenceDate: updated.occurredAt,
      });
    }

    await tx.auditLog.create({
      data: {
        userId,
        action:
          existing.status !== updated.status
            ? `TRANSACTION_STATUS_${updated.status}`
            : "TRANSACTION_UPDATED",
        entityType: "Transaction",
        entityId: updated.id,
        metadata: JSON.stringify({
          description: updated.description,
          previousStatus: existing.status,
          nextStatus: updated.status,
          amountCents: updated.amountCents.toString(),
        }),
      },
    });

    return updated;
  });
}

export async function deleteTransaction(userId: string, transactionId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({
      where: { id: transactionId, userId },
    });
    if (!existing) {
      throw new AppError("Movimentacao nao encontrada.", 404, "NOT_FOUND");
    }

    if (existing.transferGroupId) {
      const legs = await tx.transaction.findMany({
        where: { userId, transferGroupId: existing.transferGroupId },
      });
      for (const leg of legs) {
        const delta = accountBalanceDelta({
          accountId: leg.accountId,
          amountCents: leg.amountCents,
          type: leg.type as LedgerTransactionType,
          status: leg.status as LedgerTransactionStatus,
        });
        if (delta !== 0n) {
          await tx.account.update({
            where: { id: leg.accountId },
            data: { currentBalanceCents: { increment: -delta } },
          });
        }
      }
      await tx.transaction.deleteMany({
        where: { userId, transferGroupId: existing.transferGroupId },
      });
      return { deletedIds: legs.map((l) => l.id) };
    }

    if (existing.statementId && existing.type === "CARD_PAYMENT") {
      const statement = await tx.creditCardStatement.findUnique({
        where: { id: existing.statementId },
      });
      if (statement) {
        const nextPaid =
          statement.paidCents > existing.amountCents
            ? statement.paidCents - existing.amountCents
            : 0n;
        await tx.creditCardStatement.update({
          where: { id: statement.id },
          data: {
            paidCents: nextPaid,
            status: nextPaid === 0n ? "OPEN" : "PARTIALLY_PAID",
          },
        });
      }
    }

    const delta = accountBalanceDelta({
      accountId: existing.accountId,
      amountCents: existing.amountCents,
      type: existing.type as LedgerTransactionType,
      status: existing.status as LedgerTransactionStatus,
    });

    if (delta !== 0n) {
      await tx.account.update({
        where: { id: existing.accountId },
        data: { currentBalanceCents: { increment: -delta } },
      });
    }

    await tx.transaction.delete({ where: { id: existing.id } });
    await tx.auditLog.create({
      data: {
        userId,
        action: "TRANSACTION_DELETED",
        entityType: "Transaction",
        entityId: existing.id,
        metadata: JSON.stringify({
          description: existing.description,
          amountCents: existing.amountCents.toString(),
        }),
      },
    });
    return { deletedIds: [existing.id] };
  });
}

export async function listTransactionAuditLogs(userId: string, limit = 30) {
  return prisma.auditLog.findMany({
    where: { userId, entityType: "Transaction" },
    orderBy: { createdAt: "desc" },
    take: Math.min(100, Math.max(1, limit)),
  });
}

export async function listTransactions(
  userId: string,
  filters: {
    search?: string;
    type?: string;
    status?: string;
    categoryId?: string;
    accountId?: string;
    from?: Date;
    to?: Date;
    sortBy?: "occurredAt" | "amountCents" | "dueDate";
    sortOrder?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  }
) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));

  const where = {
    userId,
    ...(filters.search
      ? { description: { contains: filters.search } }
      : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.accountId ? { accountId: filters.accountId } : {}),
    ...(filters.from || filters.to
      ? {
          occurredAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
  };

  const sortField = filters.sortBy ?? "occurredAt";
  const sortDir = filters.sortOrder ?? "desc";

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: { account: true, category: true },
      orderBy: [{ [sortField]: sortDir }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.transaction.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}