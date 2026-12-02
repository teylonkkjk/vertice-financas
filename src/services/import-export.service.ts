import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { parseBRLToCents } from "@/domain/finance/money";
import { createTransaction } from "./transaction.service";
import { AppError } from "@/lib/http";

export interface PreviewRow {
  rowNumber: number;
  description: string;
  amountCents: bigint;
  type: "INCOME" | "EXPENSE";
  occurredAt: string;
  categoryName: string | null;
  status: "PAID" | "RECEIVED" | "PENDING";
  isDuplicate: boolean;
  error: string | null;
}

function parseDateFlexible(raw: string): Date | null {
  const trimmed = raw.trim();
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (br) {
    return new Date(Date.UTC(Number(br[3]), Number(br[2]) - 1, Number(br[1])));
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (iso) {
    return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export async function previewCsvImport(
  userId: string,
  input: { fileName: string; csvContent: string; defaultAccountId: string }
) {
  const account = await prisma.account.findFirst({
    where: { id: input.defaultAccountId, userId },
  });
  if (!account) {
    throw new AppError("Conta padrao nao encontrada.", 404, "ACCOUNT_NOT_FOUND");
  }

  const lines = input.csvContent
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new AppError("O arquivo CSV precisa conter cabecalho e ao menos uma linha.", 400);
  }

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());

  const descIdx = headers.findIndex((h) => h.includes("desc") || h.includes("titulo"));
  const valIdx = headers.findIndex((h) => h.includes("valor") || h.includes("amount"));
  const dateIdx = headers.findIndex((h) => h.includes("data") || h.includes("date"));
  const typeIdx = headers.findIndex((h) => h.includes("tipo") || h.includes("type"));
  const catIdx = headers.findIndex((h) => h.includes("cat"));

  if (descIdx === -1 || valIdx === -1 || dateIdx === -1) {
    throw new AppError(
      "Cabecalhos obrigatorios nao encontrados. Use colunas: data, descricao, valor (e opcionalmente tipo, categoria).",
      400
    );
  }

  const existingTxs = await prisma.transaction.findMany({
    where: { userId, accountId: account.id },
    select: { description: true, amountCents: true, occurredAt: true, type: true },
  });

  const existingFingerprints = new Set(
    existingTxs.map(
      (t) =>
        `${t.occurredAt.toISOString().slice(0, 10)}|${t.description.toLowerCase()}|${t.amountCents}|${t.type}`
    )
  );

  const preview: PreviewRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const description = cols[descIdx] ?? "";
    const rawValue = cols[valIdx] ?? "";
    const rawDate = cols[dateIdx] ?? "";
    const rawType = typeIdx >= 0 ? (cols[typeIdx] ?? "").toLowerCase() : "";
    const categoryName = catIdx >= 0 && cols[catIdx] ? cols[catIdx] : null;

    const date = parseDateFlexible(rawDate);
    if (!description || !date) {
      preview.push({
        rowNumber: i + 1,
        description,
        amountCents: 0n,
        type: "EXPENSE",
        occurredAt: "",
        categoryName,
        status: "PAID",
        isDuplicate: false,
        error: "Data ou descricao invalida.",
      });
      continue;
    }

    let signedCents: bigint;
    try {
      signedCents = parseBRLToCents(rawValue.replace(/\./g, (m) => m));
    } catch {
      const normalized = rawValue.replace(",", ".");
      const num = Number(normalized);
      if (Number.isNaN(num) || num === 0) {
        preview.push({
          rowNumber: i + 1,
          description,
          amountCents: 0n,
          type: "EXPENSE",
          occurredAt: date.toISOString(),
          categoryName,
          status: "PAID",
          isDuplicate: false,
          error: `Valor invalido: "${rawValue}"`,
        });
        continue;
      }
      signedCents = BigInt(Math.round(num * 100));
    }

    const type: "INCOME" | "EXPENSE" =
      rawType.includes("rec") || rawType === "income" || (rawType === "" && signedCents > 0n)
        ? "INCOME"
        : "EXPENSE";
    const amountCents = signedCents < 0n ? -signedCents : signedCents;
    const fp = `${date.toISOString().slice(0, 10)}|${description.toLowerCase()}|${amountCents}|${type}`;

    preview.push({
      rowNumber: i + 1,
      description,
      amountCents,
      type,
      occurredAt: date.toISOString(),
      categoryName,
      status: type === "INCOME" ? "RECEIVED" : "PAID",
      isDuplicate: existingFingerprints.has(fp),
      error: amountCents === 0n ? "Valor zerado." : null,
    });
  }

  return {
    fileName: input.fileName,
    totalRows: preview.length,
    validRows: preview.filter((r) => !r.error).length,
    duplicateRows: preview.filter((r) => r.isDuplicate).length,
    errorRows: preview.filter((r) => Boolean(r.error)).length,
    rows: preview,
  };
}

export async function previewSpreadsheetImport(
  userId: string,
  input: {
    fileName: string;
    csvContent?: string;
    xlsxBase64?: string;
    defaultAccountId: string;
  }
) {
  if (input.xlsxBase64) {
    const buffer = Buffer.from(input.xlsxBase64, "base64");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new AppError("A planilha nao contem abas validas.", 400);
    }

    const csvLines: string[] = [];
    sheet.eachRow((row) => {
      const values = (row.values as unknown[]).slice(1).map((cell) => {
        if (cell instanceof Date) {
          return cell.toISOString().slice(0, 10);
        }
        const text = String(cell ?? "").replace(/"/g, '""');
        return `"${text}"`;
      });
      if (values.some((v) => v !== '""')) {
        csvLines.push(values.join(";"));
      }
    });

    return previewCsvImport(userId, {
      fileName: input.fileName,
      csvContent: csvLines.join("\n"),
      defaultAccountId: input.defaultAccountId,
    });
  }

  return previewCsvImport(userId, {
    fileName: input.fileName,
    csvContent: input.csvContent ?? "",
    defaultAccountId: input.defaultAccountId,
  });
}

export async function commitCsvImport(
  userId: string,
  input: {
    fileName: string;
    defaultAccountId: string;
    skipDuplicates: boolean;
    rows: Array<{
      description: string;
      amountCents: bigint;
      type: "INCOME" | "EXPENSE";
      occurredAt: Date;
      categoryName?: string | null;
      status?: "PENDING" | "PAID" | "RECEIVED" | "OVERDUE";
      paymentMethod?: string;
      notes?: string | null;
    }>;
  }
) {
  const categories = await prisma.category.findMany({ where: { userId } });
  const catByName = new Map(
    categories.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c.id])
  );

  const existingTxs = await prisma.transaction.findMany({
    where: { userId, accountId: input.defaultAccountId },
    select: { description: true, amountCents: true, occurredAt: true, type: true },
  });
  const fingerprints = new Set(
    existingTxs.map(
      (t) =>
        `${t.occurredAt.toISOString().slice(0, 10)}|${t.description.toLowerCase()}|${t.amountCents}|${t.type}`
    )
  );

  let importedRows = 0;
  let skippedRows = 0;

  const batch = await prisma.importBatch.create({
    data: {
      userId,
      fileName: input.fileName,
      fileType: "csv",
      totalRows: input.rows.length,
      importedRows: 0,
      skippedRows: 0,
    },
  });

  for (const row of input.rows) {
    const fp = `${row.occurredAt.toISOString().slice(0, 10)}|${row.description.toLowerCase()}|${row.amountCents}|${row.type}`;
    if (input.skipDuplicates && fingerprints.has(fp)) {
      skippedRows += 1;
      continue;
    }

    const categoryId = row.categoryName
      ? (catByName.get(`${row.type}:${row.categoryName.toLowerCase()}`) ?? null)
      : null;

    const [created] = await createTransaction(userId, {
      accountId: input.defaultAccountId,
      categoryId,
      description: row.description,
      amountCents: row.amountCents,
      type: row.type,
      status: row.status ?? (row.type === "INCOME" ? "RECEIVED" : "PAID"),
      paymentMethod: row.paymentMethod ?? "OTHER",
      occurredAt: row.occurredAt,
      notes: row.notes ?? null,
      isRecurring: false,
      installmentsCount: 1,
    });

    await prisma.transaction.update({
      where: { id: created.id },
      data: { importBatchId: batch.id },
    });

    fingerprints.add(fp);
    importedRows += 1;
  }

  return prisma.importBatch.update({
    where: { id: batch.id },
    data: { importedRows, skippedRows },
  });
}

export async function exportFullUserBackup(userId: string) {
  const [
    user,
    accounts,
    categories,
    transactions,
    creditCards,
    budgets,
    investments,
    goals,
    debts,
    notifications,
  ] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        currency: true,
        locale: true,
        dateFormat: true,
        timezone: true,
        theme: true,
        createdAt: true,
      },
    }),
    prisma.account.findMany({ where: { userId } }),
    prisma.category.findMany({ where: { userId } }),
    prisma.transaction.findMany({ where: { userId } }),
    prisma.creditCard.findMany({
      where: { userId },
      include: { statements: true, purchases: { include: { installments: true } } },
    }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.investment.findMany({ where: { userId }, include: { contributions: true } }),
    prisma.goal.findMany({ where: { userId }, include: { contributions: true } }),
    prisma.debt.findMany({ where: { userId }, include: { payments: true } }),
    prisma.notification.findMany({ where: { userId } }),
  ]);

  return {
    schemaVersion: "1.0.0",
    exportedAt: new Date().toISOString(),
    user,
    data: {
      accounts,
      categories,
      transactions,
      creditCards,
      budgets,
      investments,
      goals,
      debts,
      notifications,
    },
  };
}

export async function restoreUserBackup(
  userId: string,
  payload: {
    schemaVersion?: string;
    data?: {
      accounts?: Array<{
        id: string;
        name: string;
        institution?: string | null;
        type: string;
        initialBalanceCents: string | number;
        currentBalanceCents: string | number;
        color?: string;
        icon?: string;
        isArchived?: boolean;
      }>;
      categories?: Array<{
        id: string;
        name: string;
        type: string;
        color?: string;
        icon?: string;
        isSystem?: boolean;
      }>;
      transactions?: Array<{
        accountId: string;
        categoryId?: string | null;
        description: string;
        amountCents: string | number;
        type: string;
        status: string;
        paymentMethod?: string;
        occurredAt: string;
        dueDate?: string | null;
        paidAt?: string | null;
        notes?: string | null;
        isRecurring?: boolean;
        recurrenceFrequency?: string | null;
      }>;
      goals?: Array<{
        name: string;
        description?: string | null;
        category: string;
        targetCents: string | number;
        currentCents: string | number;
        deadline?: string | null;
        status?: string;
      }>;
      investments?: Array<{
        name: string;
        type: string;
        institution: string;
        investedCents: string | number;
        currentValueCents: string | number;
        quantity?: string | number;
        appliedAt: string;
        reportedYieldBps?: number | null;
        notes?: string | null;
      }>;
    };
  }
) {
  if (!payload?.data) {
    throw new AppError("Arquivo de backup invalido.", 400, "INVALID_BACKUP");
  }

  return prisma.$transaction(async (tx) => {
    const accountIdMap = new Map<string, string>();
    const categoryIdMap = new Map<string, string>();

    const existingCats = await tx.category.findMany({ where: { userId } });
    for (const c of existingCats) {
      categoryIdMap.set(`${c.type}:${c.name.toLowerCase()}`, c.id);
    }

    let restoredAccounts = 0;
    let restoredCategories = 0;
    let restoredTransactions = 0;
    let restoredGoals = 0;
    let restoredInvestments = 0;

    for (const cat of payload.data?.categories ?? []) {
      const key = `${cat.type}:${cat.name.toLowerCase()}`;
      const existingId = categoryIdMap.get(key);
      if (existingId) {
        categoryIdMap.set(cat.id, existingId);
      } else {
        const created = await tx.category.create({
          data: {
            userId,
            name: cat.name,
            type: cat.type,
            color: cat.color ?? "#64748B",
            icon: cat.icon ?? "tag",
            isSystem: Boolean(cat.isSystem),
          },
        });
        categoryIdMap.set(cat.id, created.id);
        categoryIdMap.set(key, created.id);
        restoredCategories += 1;
      }
    }

    for (const acc of payload.data?.accounts ?? []) {
      const existing = await tx.account.findFirst({
        where: { userId, name: acc.name, type: acc.type },
      });
      if (existing) {
        accountIdMap.set(acc.id, existing.id);
      } else {
        const created = await tx.account.create({
          data: {
            userId,
            name: acc.name,
            institution: acc.institution ?? null,
            type: acc.type,
            initialBalanceCents: BigInt(acc.initialBalanceCents),
            currentBalanceCents: BigInt(acc.currentBalanceCents),
            color: acc.color ?? "#0F172A",
            icon: acc.icon ?? "wallet",
            isArchived: Boolean(acc.isArchived),
          },
        });
        accountIdMap.set(acc.id, created.id);
        restoredAccounts += 1;
      }
    }

    for (const t of payload.data?.transactions ?? []) {
      const mappedAccountId = accountIdMap.get(t.accountId);
      if (!mappedAccountId) continue;
      const mappedCategoryId = t.categoryId
        ? (categoryIdMap.get(t.categoryId) ?? null)
        : null;
      await tx.transaction.create({
        data: {
          userId,
          accountId: mappedAccountId,
          categoryId: mappedCategoryId,
          description: t.description,
          amountCents: BigInt(t.amountCents),
          type: t.type,
          status: t.status,
          paymentMethod: t.paymentMethod ?? "OTHER",
          occurredAt: new Date(t.occurredAt),
          dueDate: t.dueDate ? new Date(t.dueDate) : null,
          paidAt: t.paidAt ? new Date(t.paidAt) : null,
          notes: t.notes ?? null,
          isRecurring: Boolean(t.isRecurring),
          recurrenceFrequency: t.recurrenceFrequency ?? null,
        },
      });
      restoredTransactions += 1;
    }

    for (const g of payload.data?.goals ?? []) {
      await tx.goal.create({
        data: {
          userId,
          name: g.name,
          description: g.description ?? null,
          category: g.category,
          targetCents: BigInt(g.targetCents),
          currentCents: BigInt(g.currentCents),
          deadline: g.deadline ? new Date(g.deadline) : null,
          status: g.status ?? "ACTIVE",
        },
      });
      restoredGoals += 1;
    }

    for (const inv of payload.data?.investments ?? []) {
      await tx.investment.create({
        data: {
          userId,
          name: inv.name,
          type: inv.type,
          institution: inv.institution,
          investedCents: BigInt(inv.investedCents),
          currentValueCents: BigInt(inv.currentValueCents),
          quantity: Number(inv.quantity ?? 1),
          appliedAt: new Date(inv.appliedAt),
          reportedYieldBps: inv.reportedYieldBps ?? null,
          notes: inv.notes ?? null,
        },
      });
      restoredInvestments += 1;
    }

    await tx.auditLog.create({
      data: {
        userId,
        action: "BACKUP_RESTORED",
        entityType: "User",
        entityId: userId,
        metadata: JSON.stringify({
          restoredAccounts,
          restoredCategories,
          restoredTransactions,
          restoredGoals,
          restoredInvestments,
        }),
      },
    });

    return {
      restoredAccounts,
      restoredCategories,
      restoredTransactions,
      restoredGoals,
      restoredInvestments,
    };
  });
}