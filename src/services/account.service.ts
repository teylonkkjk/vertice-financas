import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/http";

export async function listAccounts(userId: string, includeArchived = false) {
  return prisma.account.findMany({
    where: {
      userId,
      ...(includeArchived ? {} : { isArchived: false }),
    },
    orderBy: [{ isArchived: "asc" }, { createdAt: "asc" }],
  });
}

export async function createAccount(
  userId: string,
  input: {
    name: string;
    institution?: string | null;
    type: string;
    initialBalanceCents: bigint;
    color: string;
    icon: string;
  }
) {
  return prisma.account.create({
    data: {
      userId,
      name: input.name,
      institution: input.institution ?? null,
      type: input.type,
      initialBalanceCents: input.initialBalanceCents,
      currentBalanceCents: input.initialBalanceCents,
      color: input.color,
      icon: input.icon,
    },
  });
}

export async function updateAccount(
  userId: string,
  accountId: string,
  input: {
    name?: string;
    institution?: string | null;
    color?: string;
    icon?: string;
    isArchived?: boolean;
  }
) {
  const account = await prisma.account.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new AppError("Conta nao encontrada.", 404, "ACCOUNT_NOT_FOUND");
  }

  return prisma.account.update({
    where: { id: account.id },
    data: input,
  });
}

export async function transferBetweenAccounts(
  userId: string,
  input: {
    fromAccountId: string;
    toAccountId: string;
    amountCents: bigint;
    occurredAt: Date;
    description?: string;
    notes?: string | null;
  }
) {
  if (input.fromAccountId === input.toAccountId) {
    throw new AppError("Selecione contas de origem e destino diferentes.", 400, "SAME_ACCOUNT");
  }
  if (input.amountCents <= 0n) {
    throw new AppError("O valor da transferencia deve ser positivo.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const [fromAcc, toAcc] = await Promise.all([
      tx.account.findFirst({ where: { id: input.fromAccountId, userId, isArchived: false } }),
      tx.account.findFirst({ where: { id: input.toAccountId, userId, isArchived: false } }),
    ]);

    if (!fromAcc || !toAcc) {
      throw new AppError("Conta de origem ou destino nao encontrada.", 404, "ACCOUNT_NOT_FOUND");
    }

    const transferGroupId = crypto.randomUUID();
    const baseDesc = input.description?.trim() || `Transferencia ${fromAcc.name} -> ${toAcc.name}`;

    const [outTx, inTx] = await Promise.all([
      tx.transaction.create({
        data: {
          userId,
          accountId: fromAcc.id,
          description: baseDesc,
          amountCents: input.amountCents,
          type: "TRANSFER_OUT",
          status: "PAID",
          paymentMethod: "TRANSFER",
          occurredAt: input.occurredAt,
          paidAt: input.occurredAt,
          notes: input.notes ?? null,
          transferGroupId,
        },
      }),
      tx.transaction.create({
        data: {
          userId,
          accountId: toAcc.id,
          description: baseDesc,
          amountCents: input.amountCents,
          type: "TRANSFER_IN",
          status: "RECEIVED",
          paymentMethod: "TRANSFER",
          occurredAt: input.occurredAt,
          paidAt: input.occurredAt,
          notes: input.notes ?? null,
          transferGroupId,
        },
      }),
    ]);

    await tx.account.update({
      where: { id: fromAcc.id },
      data: { currentBalanceCents: { decrement: input.amountCents } },
    });

    await tx.account.update({
      where: { id: toAcc.id },
      data: { currentBalanceCents: { increment: input.amountCents } },
    });

    return { transferGroupId, outTransaction: outTx, inTransaction: inTx };
  });
}