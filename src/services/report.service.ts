import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/db";
import { formatCentsToBRL } from "@/domain/finance/money";

export type ReportType =
  | "monthly"
  | "annual"
  | "income"
  | "expenses"
  | "categories"
  | "cards"
  | "networth"
  | "accounts"
  | "comparison"
  | "cashflow"
  | "debts"
  | "investments";

export interface TabularReport {
  title: string;
  subtitle: string;
  columns: string[];
  rows: string[][];
  summary: Record<string, string>;
}

const MONTH_NAMES = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

function formatDateBR(date: Date): string {
  const d = String(date.getUTCDate()).padStart(2, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const y = date.getUTCFullYear();
  return `${d}/${m}/${y}`;
}

function sanitizePdfText(input: string): string {
  return input.replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

export async function buildReportData(
  userId: string,
  params: {
    type: ReportType;
    year: number;
    month?: number;
    start?: Date;
    end?: Date;
  }
): Promise<TabularReport> {
  const { type, year, month = new Date().getUTCMonth() + 1 } = params;

  if (type === "investments") {
    const investments = await prisma.investment.findMany({
      where: { userId },
      orderBy: { currentValueCents: "desc" },
    });
    const totalInvested = investments.reduce((s, i) => s + i.investedCents, 0n);
    const totalCurrent = investments.reduce((s, i) => s + i.currentValueCents, 0n);
    return {
      title: "Relatorio de Investimentos",
      subtitle: `Posicao consolidada em ${formatDateBR(new Date())}`,
      columns: ["Ativo", "Tipo", "Instituicao", "Aplicado", "Valor Atual", "Resultado"],
      rows: investments.map((i) => [
        i.name,
        i.type,
        i.institution,
        formatCentsToBRL(i.investedCents),
        formatCentsToBRL(i.currentValueCents),
        formatCentsToBRL(i.currentValueCents - i.investedCents),
      ]),
      summary: {
        "Total Aplicado": formatCentsToBRL(totalInvested),
        "Valor Atual": formatCentsToBRL(totalCurrent),
        "Ganho/Perda": formatCentsToBRL(totalCurrent - totalInvested),
      },
    };
  }

  if (type === "debts") {
    const debts = await prisma.debt.findMany({
      where: { userId },
      orderBy: { remainingBalanceCents: "desc" },
    });
    const totalOrig = debts.reduce((s, d) => s + d.originalAmountCents, 0n);
    const totalRem = debts.reduce((s, d) => s + d.remainingBalanceCents, 0n);
    return {
      title: "Relatorio de Dividas e Emprestimos",
      subtitle: `Consolidado em ${formatDateBR(new Date())}`,
      columns: ["Divida", "Credor", "Valor Original", "Saldo Devedor", "Parcela", "Status"],
      rows: debts.map((d) => [
        d.name,
        d.creditor,
        formatCentsToBRL(d.originalAmountCents),
        formatCentsToBRL(d.remainingBalanceCents),
        formatCentsToBRL(d.installmentAmountCents),
        d.status,
      ]),
      summary: {
        "Total Original": formatCentsToBRL(totalOrig),
        "Saldo Devedor Total": formatCentsToBRL(totalRem),
      },
    };
  }

  if (type === "cards") {
    const statements = await prisma.creditCardStatement.findMany({
      where: { creditCard: { userId }, referenceYear: year },
      include: { creditCard: true },
      orderBy: [{ referenceMonth: "asc" }],
    });
    const totalCards = statements.reduce((s, st) => s + st.totalCents, 0n);
    const totalPaid = statements.reduce((s, st) => s + st.paidCents, 0n);
    return {
      title: `Gastos por Cartao (${year})`,
      subtitle: "Faturas consolidadas do ano",
      columns: ["Cartao", "Competencia", "Vencimento", "Total", "Pago", "Status"],
      rows: statements.map((st) => [
        st.creditCard.name,
        `${String(st.referenceMonth).padStart(2, "0")}/${st.referenceYear}`,
        formatDateBR(st.dueDate),
        formatCentsToBRL(st.totalCents),
        formatCentsToBRL(st.paidCents),
        st.status,
      ]),
      summary: {
        "Total Faturado": formatCentsToBRL(totalCards),
        "Total Pago": formatCentsToBRL(totalPaid),
      },
    };
  }

  if (type === "accounts") {
    const accounts = await prisma.account.findMany({
      where: { userId },
      orderBy: [{ isArchived: "asc" }, { createdAt: "asc" }],
    });
    const totalInit = accounts.reduce((s, a) => s + a.initialBalanceCents, 0n);
    const totalCurr = accounts.reduce((s, a) => s + a.currentBalanceCents, 0n);
    return {
      title: "Historico e Posicao de Contas",
      subtitle: `Saldos consolidados em ${formatDateBR(new Date())}`,
      columns: ["Conta", "Instituicao", "Tipo", "Saldo Inicial", "Saldo Atual", "Situacao"],
      rows: accounts.map((a) => [
        a.name,
        a.institution ?? "—",
        a.type,
        formatCentsToBRL(a.initialBalanceCents),
        formatCentsToBRL(a.currentBalanceCents),
        a.isArchived ? "Arquivada" : "Ativa",
      ]),
      summary: {
        "Saldo Inicial Somado": formatCentsToBRL(totalInit),
        "Saldo Atual Somado": formatCentsToBRL(totalCurr),
        "Variacao Liquida": formatCentsToBRL(totalCurr - totalInit),
      },
    };
  }

  if (type === "comparison" || type === "networth") {
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

    const [yearTxs, yearCardInsts, accounts, investments, debts] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          userId,
          occurredAt: { gte: yearStart, lte: yearEnd },
          status: { in: ["PAID", "RECEIVED"] },
          type: { in: ["INCOME", "EXPENSE"] },
        },
        select: { type: true, amountCents: true, occurredAt: true },
      }),
      prisma.creditCardInstallment.findMany({
        where: {
          purchase: { creditCard: { userId } },
          statement: { referenceYear: year },
        },
        include: { statement: { select: { referenceMonth: true } } },
      }),
      prisma.account.findMany({ where: { userId, isArchived: false } }),
      prisma.investment.findMany({ where: { userId } }),
      prisma.debt.findMany({ where: { userId, status: "ACTIVE" } }),
    ]);

    const buckets = Array.from({ length: 12 }, (_, i) => ({
      label: `${MONTH_NAMES[i]}/${year}`,
      income: 0n,
      expense: 0n,
    }));

    for (const tx of yearTxs) {
      const idx = tx.occurredAt.getUTCMonth();
      if (tx.type === "INCOME") buckets[idx].income += tx.amountCents;
      if (tx.type === "EXPENSE") buckets[idx].expense += tx.amountCents;
    }
    for (const inst of yearCardInsts) {
      const idx = inst.statement.referenceMonth - 1;
      if (idx >= 0 && idx < 12) buckets[idx].expense += inst.amountCents;
    }

    const totalInvestments = investments.reduce((s, i) => s + i.currentValueCents, 0n);
    const totalDebts = debts.reduce((s, d) => s + d.remainingBalanceCents, 0n);
    let runningCash = accounts.reduce((s, a) => s + a.initialBalanceCents, 0n);

    if (type === "networth") {
      const rows = buckets.map((b) => {
        const net = b.income - b.expense;
        runningCash += net;
        const estimatedNetWorth = runningCash + totalInvestments - totalDebts;
        return [
          b.label,
          formatCentsToBRL(net),
          formatCentsToBRL(runningCash),
          formatCentsToBRL(totalInvestments),
          formatCentsToBRL(totalDebts),
          formatCentsToBRL(estimatedNetWorth),
        ];
      });
      const currentAccounts = accounts.reduce((s, a) => s + a.currentBalanceCents, 0n);
      return {
        title: `Evolucao do Patrimonio (${year})`,
        subtitle: "Composicao mensal entre caixa, investimentos e dividas",
        columns: ["Mes", "Resultado Mensal", "Caixa Acumulado", "Investimentos", "Dividas", "Patrimonio Est."],
        rows,
        summary: {
          "Saldo Atual em Contas": formatCentsToBRL(currentAccounts),
          "Total Investido": formatCentsToBRL(totalInvestments),
          "Dividas Ativas": formatCentsToBRL(totalDebts),
          "Patrimonio Liquido Atual": formatCentsToBRL(
            currentAccounts + totalInvestments - totalDebts
          ),
        },
      };
    }

    let totalInc = 0n;
    let totalExp = 0n;
    const rows = buckets.map((b) => {
      totalInc += b.income;
      totalExp += b.expense;
      return [
        b.label,
        formatCentsToBRL(b.income),
        formatCentsToBRL(b.expense),
        formatCentsToBRL(b.income - b.expense),
      ];
    });
    return {
      title: `Comparacao Entre Meses (${year})`,
      subtitle: "Receitas, despesas (incluindo cartao) e saldo liquido mes a mes",
      columns: ["Mes", "Receitas", "Despesas", "Saldo Liquido"],
      rows,
      summary: {
        "Receitas Totais no Ano": formatCentsToBRL(totalInc),
        "Despesas Totais no Ano": formatCentsToBRL(totalExp),
        "Resultado Anual": formatCentsToBRL(totalInc - totalExp),
      },
    };
  }

  const start =
    params.start ??
    (type === "annual"
      ? new Date(Date.UTC(year, 0, 1))
      : new Date(Date.UTC(year, month - 1, 1)));
  const end =
    params.end ??
    (type === "annual"
      ? new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999))
      : new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)));

  const typeFilter =
    type === "income"
      ? ["INCOME"]
      : type === "expenses"
        ? ["EXPENSE"]
        : ["INCOME", "EXPENSE"];

  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      occurredAt: { gte: start, lte: end },
      type: { in: typeFilter },
    },
    include: { account: true, category: true },
    orderBy: { occurredAt: "asc" },
  });

  if (type === "categories") {
    const totals = new Map<string, bigint>();
    for (const tx of transactions) {
      if (tx.type !== "EXPENSE") continue;
      const key = tx.category?.name ?? "Sem categoria";
      totals.set(key, (totals.get(key) ?? 0n) + tx.amountCents);
    }
    const cardInstallments = await prisma.creditCardInstallment.findMany({
      where: {
        purchase: { creditCard: { userId } },
        statement: { dueDate: { gte: start, lte: end } },
      },
      include: { purchase: { include: { category: true } } },
    });
    for (const inst of cardInstallments) {
      const key = inst.purchase.category?.name ?? "Sem categoria";
      totals.set(key, (totals.get(key) ?? 0n) + inst.amountCents);
    }

    const sorted = Array.from(totals.entries()).sort((a, b) => (a[1] < b[1] ? 1 : -1));
    const totalAll = sorted.reduce((s, [, v]) => s + v, 0n);
    return {
      title: `Gastos por Categoria (${formatDateBR(start)} a ${formatDateBR(end)})`,
      subtitle: "Despesas diretas e faturas de cartao no periodo",
      columns: ["Categoria", "Total Gasto"],
      rows: sorted.map(([name, val]) => [name, formatCentsToBRL(val)]),
      summary: { "Total de Despesas": formatCentsToBRL(totalAll) },
    };
  }

  let incomeTotal = 0n;
  let expenseTotal = 0n;
  for (const tx of transactions) {
    if (tx.type === "INCOME") incomeTotal += tx.amountCents;
    if (tx.type === "EXPENSE") expenseTotal += tx.amountCents;
  }

  const titleByType: Record<string, string> = {
    annual: `Demonstrativo Anual (${year})`,
    cashflow: `Fluxo de Caixa (${String(month).padStart(2, "0")}/${year})`,
    income: `Receitas por Periodo (${formatDateBR(start)} a ${formatDateBR(end)})`,
    expenses: `Despesas por Periodo (${formatDateBR(start)} a ${formatDateBR(end)})`,
    monthly: `Demonstrativo Mensal (${String(month).padStart(2, "0")}/${year})`,
  };

  const summary: Record<string, string> = {};
  if (type !== "expenses") summary["Total Receitas"] = formatCentsToBRL(incomeTotal);
  if (type !== "income") summary["Total Despesas"] = formatCentsToBRL(expenseTotal);
  if (type !== "income" && type !== "expenses") {
    summary["Saldo do Periodo"] = formatCentsToBRL(incomeTotal - expenseTotal);
  }

  return {
    title: titleByType[type] ?? `Relatorio Financeiro (${year})`,
    subtitle: `Periodo de ${formatDateBR(start)} a ${formatDateBR(end)}`,
    columns: ["Data", "Descricao", "Tipo", "Categoria", "Conta", "Status", "Valor"],
    rows: transactions.map((tx) => [
      formatDateBR(tx.occurredAt),
      tx.description,
      tx.type === "INCOME" ? "Receita" : "Despesa",
      tx.category?.name ?? "Sem categoria",
      tx.account.name,
      tx.status,
      formatCentsToBRL(tx.amountCents),
    ]),
    summary,
  };
}

export function exportReportToCSV(report: TabularReport): string {
  const escapeCell = (cell: string) => `"${cell.replace(/"/g, '""')}"`;

  const lines = [
    report.columns.map(escapeCell).join(";"),
    ...report.rows.map((row) => row.map(escapeCell).join(";")),
  ];
  return "\uFEFF" + lines.join("\r\n");
}

export async function exportReportToXLSX(report: TabularReport): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Vertice Financas";
  const sheet = workbook.addWorksheet("Relatorio");

  sheet.addRow([report.title]);
  sheet.addRow([report.subtitle]);
  sheet.addRow([]);
  const headerRow = sheet.addRow(report.columns);
  headerRow.font = { bold: true };

  for (const row of report.rows) {
    sheet.addRow(row);
  }

  sheet.addRow([]);
  for (const [label, value] of Object.entries(report.summary)) {
    const r = sheet.addRow([label, value]);
    r.font = { bold: true };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

export async function exportReportToPDF(report: TabularReport): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([595, 842]);
  let y = 795;

  page.drawText(sanitizePdfText(report.title), {
    x: 40,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  y -= 18;
  page.drawText(sanitizePdfText(report.subtitle), {
    x: 40,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.39, 0.45, 0.55),
  });
  y -= 26;

  for (const [k, v] of Object.entries(report.summary)) {
    page.drawText(sanitizePdfText(`${k}: ${v}`), {
      x: 40,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 15;
  }

  y -= 12;
  const colWidth = Math.floor(515 / Math.max(1, report.columns.length));
  report.columns.forEach((col, idx) => {
    page.drawText(sanitizePdfText(col).slice(0, 18), {
      x: 40 + idx * colWidth,
      y,
      size: 8.5,
      font: fontBold,
    });
  });
  y -= 14;

  for (const row of report.rows) {
    if (y < 50) {
      page = pdfDoc.addPage([595, 842]);
      y = 795;
    }
    row.forEach((cell, idx) => {
      page.drawText(sanitizePdfText(cell).slice(0, 20), {
        x: 40 + idx * colWidth,
        y,
        size: 8,
        font: fontRegular,
      });
    });
    y -= 13;
  }

  return pdfDoc.save();
}
