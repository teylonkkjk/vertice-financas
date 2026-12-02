import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { registerUser } from "@/services/auth.service";
import { createAccount } from "@/services/account.service";
import { createTransaction } from "@/services/transaction.service";
import {
  addInvestmentContribution,
  createInvestment,
  listInvestments,
  updateInvestment,
} from "@/services/investment.service";
import { addGoalContribution, createGoal, listGoals } from "@/services/goal.service";
import {
  createDebt,
  recordDebtPayment,
  simulateUserDebts,
} from "@/services/debt.service";
import { getFinancialIntelligence } from "@/services/intelligence.service";
import {
  buildReportData,
  exportReportToCSV,
  exportReportToPDF,
  exportReportToXLSX,
} from "@/services/report.service";
import {
  commitCsvImport,
  exportFullUserBackup,
  previewCsvImport,
  previewSpreadsheetImport,
  restoreUserBackup,
} from "@/services/import-export.service";
import { listTransactionAuditLogs } from "@/services/transaction.service";
import { scanFinancialAlerts } from "@/services/settings.service";
import {
  buildOfficialReceitaPayload,
  calculateTaxOperation,
  parseOfficialReceitaResponse,
} from "@/services/tax-calculator.service";
import ExcelJS from "exceljs";

const createdUserIds: string[] = [];

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
});

describe("Integracao Estendida: Investimentos, Metas, Dividas, Relatorios, Importacao e Inteligencia", () => {
  it("gerencia investimentos, metas com alerta de conclusao, dividas e simulador Avalanche vs Bola de Neve", async () => {
    const suffix = `${Date.now()}_ext1`;
    const user = await registerUser({
      name: "Patrimonio Tester",
      email: `pat_${suffix}@vertice.test`,
      password: "SenhaForte@123",
    });
    createdUserIds.push(user.id);

    // Investimento + aporte + atualizacao manual de valor
    const inv = await createInvestment(user.id, {
      name: "CDB Liquidez Diaria",
      type: "CDB",
      institution: "BTG",
      investedCents: 1_000_000n, // R$ 10.000
      quantity: 1,
      appliedAt: new Date(Date.UTC(2026, 0, 10)),
      reportedYieldBps: 1125,
    });
    await addInvestmentContribution(user.id, inv.id, {
      amountCents: 200_000n, // + R$ 2.000
      quantity: 0,
      occurredAt: new Date(Date.UTC(2026, 1, 10)),
    });
    await updateInvestment(user.id, inv.id, {
      currentValueCents: 1_260_000n, // R$ 12.600 (+600 ganho)
    });

    const invList = await listInvestments(user.id);
    expect(invList.summary.totalInvestedCents).toBe(1_200_000n);
    expect(invList.summary.totalCurrentCents).toBe(1_260_000n);
    expect(invList.summary.totalGainLossCents).toBe(60_000n);

    // Meta financeira -> conclui e gera notificacao GOAL_REACHED
    const goal = await createGoal(user.id, {
      name: "Reserva de Emergencia",
      category: "Reserva",
      targetCents: 500_000n,
      currentCents: 300_000n,
    });
    await addGoalContribution(user.id, goal.id, {
      amountCents: 200_000n,
      occurredAt: new Date(),
    });
    const [updatedGoal] = await listGoals(user.id);
    expect(updatedGoal.status).toBe("COMPLETED");
    expect(updatedGoal.progressPercent).toBe(100);

    const goalNotif = await prisma.notification.findFirst({
      where: { userId: user.id, type: "GOAL_REACHED" },
    });
    expect(goalNotif).not.toBeNull();

    // Dividas + amortizacao + simulacao Avalanche vs Snowball
    const debtHighRate = await createDebt(user.id, {
      name: "Cartao Parcelado",
      creditor: "Banco X",
      originalAmountCents: 600_000n,
      monthlyInterestRateBps: 450, // 4,5% a.m.
      totalInstallments: 12,
      installmentAmountCents: 65_000n,
      firstDueDate: new Date(Date.UTC(2026, 11, 10)),
    });
    await createDebt(user.id, {
      name: "Emprestimo Pessoal",
      creditor: "Banco Y",
      originalAmountCents: 300_000n,
      monthlyInterestRateBps: 150, // 1,5% a.m.
      totalInstallments: 10,
      installmentAmountCents: 35_000n,
      firstDueDate: new Date(Date.UTC(2026, 11, 15)),
    });

    await recordDebtPayment(user.id, debtHighRate.id, {
      installmentNumber: 1,
      amountCents: 65_000n,
      principalCents: 50_000n,
      interestCents: 15_000n,
      paidAt: new Date(Date.UTC(2026, 11, 10)),
    });

    const sim = await simulateUserDebts(user.id, 30_000n); // + R$ 300/mes
    expect(sim.avalanche.unpayable).toBe(false);
    expect(sim.avalanche.totalInterestCents).toBeLessThanOrEqual(
      sim.snowball.totalInterestCents
    );
  });

  it("gera relatorios reais (CSV, XLSX, PDF), importa CSV com deteccao de duplicatas, analisa inteligencia e exporta backup LGPD", async () => {
    const suffix = `${Date.now()}_ext2`;
    const user = await registerUser({
      name: "Analytics Tester",
      email: `ana_${suffix}@vertice.test`,
      password: "SenhaForte@123",
    });
    createdUserIds.push(user.id);

    const acc = await createAccount(user.id, {
      name: "Conta Corrente",
      type: "CHECKING",
      initialBalanceCents: 200_000n,
      color: "#0F172A",
      icon: "wallet",
    });

    const foodCat = await prisma.category.findFirstOrThrow({
      where: { userId: user.id, name: "Alimentacao", type: "EXPENSE" },
    });

    await createTransaction(user.id, {
      accountId: acc.id,
      description: "Salario Dezembro",
      amountCents: 800_000n,
      type: "INCOME",
      status: "RECEIVED",
      paymentMethod: "TRANSFER",
      occurredAt: new Date(Date.UTC(2026, 11, 1)),
      isRecurring: false,
      installmentsCount: 1,
    });

    await createTransaction(user.id, {
      accountId: acc.id,
      categoryId: foodCat.id,
      description: "Mercado Central",
      amountCents: 150_000n,
      type: "EXPENSE",
      status: "PAID",
      paymentMethod: "DEBIT",
      occurredAt: new Date(Date.UTC(2026, 11, 2)),
      isRecurring: false,
      installmentsCount: 1,
    });

    // Conta atrasada para scanner de alertas
    await createTransaction(user.id, {
      accountId: acc.id,
      description: "Energia Eletrica",
      amountCents: 25_000n,
      type: "EXPENSE",
      status: "PENDING",
      paymentMethod: "BOLETO",
      occurredAt: new Date(Date.UTC(2026, 10, 20)),
      dueDate: new Date(Date.UTC(2026, 10, 25)),
      isRecurring: false,
      installmentsCount: 1,
    });

    const scan = await scanFinancialAlerts(user.id, new Date(Date.UTC(2026, 11, 1)));
    expect(scan.createdCount).toBe(1);

    // Previa CSV (1 linha duplicada + 1 nova)
    const csvSample = [
      "data;descricao;valor;tipo;categoria",
      "02/12/2026;Mercado Central;1.500,00;despesa;Alimentacao",
      "03/12/2026;Padaria Pao Quente;45,50;despesa;Alimentacao",
    ].join("\n");

    const preview = await previewCsvImport(user.id, {
      fileName: "extrato.csv",
      csvContent: csvSample,
      defaultAccountId: acc.id,
    });
    expect(preview.totalRows).toBe(2);
    expect(preview.duplicateRows).toBe(1);

    const batch = await commitCsvImport(user.id, {
      fileName: "extrato.csv",
      defaultAccountId: acc.id,
      skipDuplicates: true,
      rows: preview.rows
        .filter((r) => !r.error)
        .map((r) => ({
          description: r.description,
          amountCents: r.amountCents,
          type: r.type,
          occurredAt: new Date(r.occurredAt),
          categoryName: r.categoryName,
          status: r.status,
        })),
    });
    expect(batch.importedRows).toBe(1);
    expect(batch.skippedRows).toBe(1);

    // Relatorios reais: CSV, XLSX e PDF
    const report = await buildReportData(user.id, {
      type: "monthly",
      year: 2026,
      month: 12,
    });
    const csvOut = exportReportToCSV(report);
    const xlsxOut = await exportReportToXLSX(report);
    const pdfOut = await exportReportToPDF(report);

    expect(csvOut).toContain("Mercado Central");
    expect(xlsxOut.byteLength).toBeGreaterThan(1000);
    expect(new TextDecoder().decode(pdfOut.slice(0, 5))).toBe("%PDF-");

    // Inteligencia Financeira
    const intel = await getFinancialIntelligence(user.id, new Date(Date.UTC(2026, 11, 10)));
    expect(intel.topCategory?.name).toBe("Alimentacao");
    expect(intel.topCategory?.amountCents).toBe(154_550n); // 1.500,00 + 45,50
    expect(intel.insights.length).toBeGreaterThan(0);

    // Backup completo LGPD
    const backup = await exportFullUserBackup(user.id);
    expect(backup.data.accounts.length).toBe(1);
    expect(backup.data.transactions.length).toBe(4);

    // Todos os 12 tipos de relatorio obrigatorios
    const reportTypes = [
      "monthly",
      "annual",
      "income",
      "expenses",
      "categories",
      "cards",
      "networth",
      "accounts",
      "comparison",
      "cashflow",
      "debts",
      "investments",
    ] as const;
    for (const rType of reportTypes) {
      const rep = await buildReportData(user.id, { type: rType, year: 2026, month: 12 });
      expect(rep.title.length).toBeGreaterThan(3);
      expect(rep.columns.length).toBeGreaterThan(0);
    }

    // Historico de alteracoes de transacoes
    const logs = await listTransactionAuditLogs(user.id, 10);
    expect(logs.length).toBeGreaterThan(0);

    // Importacao de planilha XLSX
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Extrato");
    ws.addRow(["data", "descricao", "valor", "tipo", "categoria"]);
    ws.addRow(["04/12/2026", "Farmacia Central", "89,90", "despesa", "Saude"]);
    const xlsxBuf = await wb.xlsx.writeBuffer();
    const xlsxBase64 = Buffer.from(xlsxBuf as ArrayBuffer).toString("base64");

    const xlsxPreview = await previewSpreadsheetImport(user.id, {
      fileName: "extrato.xlsx",
      xlsxBase64,
      defaultAccountId: acc.id,
    });
    expect(xlsxPreview.totalRows).toBe(1);
    expect(xlsxPreview.validRows).toBe(1);
    expect(xlsxPreview.rows[0].amountCents).toBe(8_990n);

    // Restauracao de backup JSON em novo usuario
    const userRestore = await registerUser({
      name: "Restore Target",
      email: `restore_${suffix}@vertice.test`,
      password: "SenhaForte@123",
    });
    createdUserIds.push(userRestore.id);

    const restored = await restoreUserBackup(
      userRestore.id,
      JSON.parse(
        JSON.stringify(backup, (_k, v) => (typeof v === "bigint" ? v.toString() : v))
      )
    );
    expect(restored.restoredAccounts).toBe(1);
    expect(restored.restoredTransactions).toBe(4);

    // Integracao Calculadora Tributaria RTC (Receita Federal)
    const taxResult = await calculateTaxOperation({
      regime: "REGIME_REGULAR",
      mode: "MANUAL_RATES",
      uf: "CE",
      municipioIbge: 2304400,
      ncm: "10063021",
      cst: "200",
      cClassTrib: "200003",
      baseCalculoCents: 100_000n,
      quantidade: 1,
      unidade: "UN",
      aliquotasNominais: {
        cbs: 8.8,
        ibsEstadual: 0.05,
        ibsMunicipal: 0.05,
        impostoSeletivo: 0,
      },
    });
    expect(taxResult.source).toBe("MANUAL_RATES_FALLBACK");
    expect(taxResult.breakdown.cbsCents).toBe(8_800n);
    expect(taxResult.breakdown.totalTaxCents).toBe(8_900n);
    expect(buildOfficialReceitaPayload({
      regime: "REGIME_REGULAR",
      mode: "AUTO",
      uf: "RS",
      municipioIbge: 4314902,
      ncm: "10063021",
      cst: "200",
      cClassTrib: "200003",
      baseCalculoCents: 10_000n,
      quantidade: 20,
      unidade: "KG",
    }).municipio).toBe(4314902);

    const parsedOfficial = parseOfficialReceitaResponse(120_000n, {
      objetos: [
        {
          nObj: 1,
          estadoItem: "CALCULO_SIMULADO",
          tribCalc: {
            IBSCBS: {
              CST: "200",
              cClassTrib: "200028",
              gIBSCBS: {
                vBC: "1200.00",
                gIBSUF: { vIBSUF: "0.24" },
                gIBSMun: { vIBSMun: "0.24" },
                gCBS: { vCBS: "42.24" },
              },
            },
            IS: { vIS: "0.00" },
          },
        },
      ],
    });
    expect(parsedOfficial.cbsCents).toBe(4_224n);
    expect(parsedOfficial.ibsEstadualCents).toBe(24n);
    expect(parsedOfficial.ibsMunicipalCents).toBe(24n);
    expect(parsedOfficial.totalTaxCents).toBe(4_272n);
  });
});