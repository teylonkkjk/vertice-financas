import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { AppError } from "@/lib/http";
import { formatCentsToBRL } from "@/domain/finance/money";

export async function updateUserProfile(
  userId: string,
  input: {
    name?: string;
    avatarUrl?: string | null;
    currency?: string;
    dateFormat?: string;
    timezone?: string;
    theme?: string;
    notificationPrefs?: Record<string, unknown>;
    reportPrefs?: Record<string, unknown>;
  }
) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.dateFormat !== undefined ? { dateFormat: input.dateFormat } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
      ...(input.notificationPrefs !== undefined
        ? { notificationPrefs: JSON.stringify(input.notificationPrefs) }
        : {}),
      ...(input.reportPrefs !== undefined
        ? { reportPrefs: JSON.stringify(input.reportPrefs) }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
      currency: true,
      dateFormat: true,
      timezone: true,
      theme: true,
      notificationPrefs: true,
      reportPrefs: true,
    },
  });
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError("Senha atual incorreta.", 400, "INVALID_PASSWORD");
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.auditLog.create({
      data: {
        userId,
        action: "PASSWORD_CHANGED",
        entityType: "User",
        entityId: userId,
      },
    }),
    prisma.notification.create({
      data: {
        userId,
        type: "SYSTEM_SECURITY",
        title: "Senha alterada com sucesso",
        message: "A senha da sua conta foi atualizada.",
      },
    }),
  ]);
  return { ok: true };
}

export async function deleteUserAccountLGPD(userId: string) {
  await prisma.user.delete({ where: { id: userId } });
  return { deleted: true };
}

export async function scanFinancialAlerts(userId: string, now = new Date()) {
  const threeDaysAhead = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  const [pendingTxs, openStatements, existingAlerts] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        status: { in: ["PENDING", "OVERDUE"] },
        dueDate: { not: null, lte: threeDaysAhead },
      },
    }),
    prisma.creditCardStatement.findMany({
      where: {
        creditCard: { userId },
        status: { in: ["OPEN", "CLOSED", "PARTIALLY_PAID"] },
        dueDate: { lte: threeDaysAhead },
      },
      include: { creditCard: true },
    }),
    prisma.notification.findMany({
      where: { userId, isRead: false },
      select: { entityType: true, entityId: true, type: true },
    }),
  ]);

  const existingKeys = new Set(
    existingAlerts.map((a) => `${a.type}:${a.entityType}:${a.entityId}`)
  );
  const toCreate: Array<{
    userId: string;
    type: string;
    title: string;
    message: string;
    entityType: string;
    entityId: string;
  }> = [];

  for (const tx of pendingTxs) {
    if (!tx.dueDate) continue;
    const isOverdue = tx.dueDate < now;
    if (isOverdue && tx.status === "PENDING") {
      await prisma.transaction.update({
        where: { id: tx.id },
        data: { status: "OVERDUE" },
      });
    }

    const type =
      tx.type === "INCOME"
        ? "INCOME_EXPECTED"
        : isOverdue
          ? "BILL_OVERDUE"
          : "BILL_DUE_SOON";
    const key = `${type}:Transaction:${tx.id}`;
    if (existingKeys.has(key)) continue;

    toCreate.push({
      userId,
      type,
      title:
        type === "INCOME_EXPECTED"
          ? `Recebimento previsto: ${tx.description}`
          : isOverdue
            ? `Conta atrasada: ${tx.description}`
            : `Conta vence em breve: ${tx.description}`,
      message: `Valor de ${formatCentsToBRL(tx.amountCents)}.`,
      entityType: "Transaction",
      entityId: tx.id,
    });
    existingKeys.add(key);
  }

  for (const st of openStatements) {
    const remaining = st.totalCents - st.paidCents;
    if (remaining <= 0n) continue;
    const key = `CARD_STATEMENT_DUE:CreditCardStatement:${st.id}`;
    if (existingKeys.has(key)) continue;
    toCreate.push({
      userId,
      type: "CARD_STATEMENT_DUE",
      title: `Fatura ${st.creditCard.name} proxima do vencimento`,
      message: `Valor em aberto: ${formatCentsToBRL(remaining)}.`,
      entityType: "CreditCardStatement",
      entityId: st.id,
    });
  }

  if (toCreate.length > 0) {
    await prisma.notification.createMany({ data: toCreate });
  }

  return { createdCount: toCreate.length };
}