import { describe, expect, it } from "vitest";
import { formatCentsToBRL, parseBRLToCents } from "@/domain/finance/money";
import { splitInstallments } from "@/domain/finance/installments";
import {
  calculateAvailableCreditLimit,
  resolveStatementReference,
} from "@/domain/finance/credit-card";
import {
  accountBalanceDelta,
  computeConsolidatedSnapshot,
} from "@/domain/finance/ledger";
import { evaluateBudget } from "@/domain/finance/budget";
import {
  calculateTaxesFromRatesCents,
  percentToBps,
} from "@/domain/finance/tax";

describe("Integridade Matemática e Regras Financeiras", () => {
  it("converte e formata valores em Real sem erro de ponto flutuante", () => {
    expect(parseBRLToCents("R$ 1.250,00")).toBe(125_000n);
    expect(parseBRLToCents("0,10") + parseBRLToCents("0,20")).toBe(30n);
    expect(formatCentsToBRL(125_000n)).toBe("R$ 1.250,00");
    expect(formatCentsToBRL(-75_000n)).toBe("-R$ 750,00");
  });

  it("atualiza saldo corretamente após despesa (R$ 5.000,00 - R$ 750,00 = R$ 4.250,00)", () => {
    const initialBalance = 500_000n;
    const delta = accountBalanceDelta({
      accountId: "acc-1",
      amountCents: 75_000n,
      type: "EXPENSE",
      status: "PAID",
    });
    expect(initialBalance + delta).toBe(425_000n);
  });

  it("mantém patrimônio inalterado em transferência entre contas próprias", () => {
    const accA =
      500_000n +
      accountBalanceDelta({
        accountId: "acc-a",
        amountCents: 50_000n,
        type: "TRANSFER_OUT",
        status: "PAID",
      });
    const accB =
      100_000n +
      accountBalanceDelta({
        accountId: "acc-b",
        amountCents: 50_000n,
        type: "TRANSFER_IN",
        status: "RECEIVED",
      });

    expect(accA).toBe(450_000n);
    expect(accB).toBe(150_000n);

    const snapshot = computeConsolidatedSnapshot({
      accountBalancesCents: [accA, accB],
      settledTransactionsInPeriod: [
        { accountId: "acc-a", amountCents: 50_000n, type: "TRANSFER_OUT", status: "PAID" },
        { accountId: "acc-b", amountCents: 50_000n, type: "TRANSFER_IN", status: "RECEIVED" },
      ],
      creditCardExpensesInPeriodCents: 0n,
      totalInvestedCents: 0n,
      totalDebtRemainingCents: 0n,
      unpaidCreditCardTotalCents: 0n,
    });

    expect(snapshot.totalIncomeCents).toBe(0n);
    expect(snapshot.totalExpenseCents).toBe(0n);
    expect(snapshot.netWorthCents).toBe(600_000n);
  });

  it("distribui parcelas com resto de centavos sem perda e datas seguras em fevereiro", () => {
    const installments = splitInstallments(
      10_000n,
      3,
      new Date(Date.UTC(2026, 0, 31))
    );

    expect(installments.map((i) => i.amountCents)).toEqual([3_334n, 3_333n, 3_333n]);
    expect(installments.reduce((acc, i) => acc + i.amountCents, 0n)).toBe(10_000n);
    expect(installments[1].dueDate.toISOString().slice(0, 10)).toBe("2026-02-28");
  });

  it("aloca fatura pelo dia de fechamento e não duplica despesa ao pagar a fatura", () => {
    const beforeClose = resolveStatementReference(new Date(Date.UTC(2026, 4, 9)), 10);
    const onClose = resolveStatementReference(new Date(Date.UTC(2026, 4, 10)), 10);

    expect(beforeClose).toEqual({ referenceYear: 2026, referenceMonth: 5 });
    expect(onClose).toEqual({ referenceYear: 2026, referenceMonth: 6 });
    expect(calculateAvailableCreditLimit(500_000n, 120_000n)).toBe(380_000n);

    const snapshot = computeConsolidatedSnapshot({
      accountBalancesCents: [380_000n],
      settledTransactionsInPeriod: [
        { accountId: "acc-1", amountCents: 120_000n, type: "CARD_PAYMENT", status: "PAID" },
      ],
      creditCardExpensesInPeriodCents: 120_000n,
      totalInvestedCents: 0n,
      totalDebtRemainingCents: 0n,
      unpaidCreditCardTotalCents: 0n,
    });

    expect(snapshot.totalExpenseCents).toBe(120_000n);
    expect(snapshot.netWorthCents).toBe(380_000n);
  });

  it("dispara alertas de orçamento exatamente em 50%, 75%, 90% e 100%", () => {
    expect(evaluateBudget(49_999n, 100_000n).triggeredThresholds).toEqual([]);
    expect(evaluateBudget(50_000n, 100_000n).triggeredThresholds).toEqual([50]);
    expect(evaluateBudget(90_000n, 100_000n).triggeredThresholds).toEqual([50, 75, 90]);
    expect(evaluateBudget(105_000n, 100_000n).isExceeded).toBe(true);
  });

  it("calcula CBS, IBS e Imposto Seletivo em centavos sem ponto flutuante", () => {
    const res = calculateTaxesFromRatesCents(100_000n, {
      cbsBps: percentToBps(8.8),
      ibsEstadualBps: percentToBps(0.05),
      ibsMunicipalBps: percentToBps(0.05),
      impostoSeletivoBps: percentToBps(1.0),
    });

    expect(res.cbsCents).toBe(8_800n);
    expect(res.ibsEstadualCents).toBe(50n);
    expect(res.ibsMunicipalCents).toBe(50n);
    expect(res.impostoSeletivoCents).toBe(1_000n);
    expect(res.totalTaxCents).toBe(9_900n);
    expect(res.netAfterTaxCents).toBe(90_100n);
    expect(res.effectiveRateBps).toBe(990);
  });
});