import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { authenticateUser, registerUser } from "@/services/auth.service";
import { createAccount, transferBetweenAccounts } from "@/services/account.service";
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  updateTransaction,
} from "@/services/transaction.service";
import {
  createCreditCard,
  listCreditCardsWithLimits,
  payCardStatement,
  registerCardPurchase,
} from "@/services/credit-card.service";
import { upsertBudget } from "@/services/budget.service";
import { getDashboardSummary } from "@/services/dashboard.service";

const createdUserIds: string[] = [];

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
});

describe("Integracao Real com Banco SQLite (Servicos Financeiros)", () => {
  it("cadastra usuarios, autentica com scrypt e garante isolamento total de dados", async () => {
    const suffix = Date.now();
    const userA = await registerUser({
      name: "Usuario A",
      email: `usera_${suffix}@vertice.test`,
      password: "SenhaForte@123",
    });
    const userB = await registerUser({
      name: "Usuario B",
      email: `userb_${suffix}@vertice.test`,
      password: "SenhaForte@123",
    });
    createdUserIds.push(userA.id, userB.id);

    const logged = await authenticateUser({
      email: userA.email,
      password: "SenhaForte@123",
    });
    expect(logged.id).toBe(userA.id);

    await expect(
      authenticateUser({ email: userA.email, password: "SenhaErrada" })
    ).rejects.toThrow();

    const accA = await createAccount(userA.id, {
      name: "Conta Principal A",
      type: "CHECKING",
      initialBalanceCents: 500_000n,
      color: "#0F172A",
      icon: "wallet",
    });

    await expect(
      createTransaction(userB.id, {
        accountId: accA.id,
        description: "Tentativa indevida",
        amountCents: 10_000n,
        type: "EXPENSE",
        paymentMethod: "PIX",
        occurredAt: new Date(),
        isRecurring: false,
        installmentsCount: 1,
      })
    ).rejects.toThrow("Conta bancaria nao encontrada.");

    const listB = await listTransactions(userB.id, {});
    expect(listB.items).toHaveLength(0);
  });

  it("executa receitas, despesas, edicao, exclusao e transferencias preservando saldos e patrimonio", async () => {
    const suffix = `${Date.now()}_2`;
    const user = await registerUser({
      name: "Tester Financeiro",
      email: `fin_${suffix}@vertice.test`,
      password: "SenhaForte@123",
    });
    createdUserIds.push(user.id);

    const contaCorrente = await createAccount(user.id, {
      name: "Nubank",
      type: "DIGITAL",
      initialBalanceCents: 500_000n, // R$ 5.000,00
      color: "#820AD1",
      icon: "landmark",
    });
    const poupanca = await createAccount(user.id, {
      name: "Reserva",
      type: "SAVINGS",
      initialBalanceCents: 100_000n, // R$ 1.000,00
      color: "#059669",
      icon: "piggy-bank",
    });

    // Despesa de R$ 750,00 -> saldo deve virar R$ 4.250,00
    const [expense] = await createTransaction(user.id, {
      accountId: contaCorrente.id,
      description: "Supermercado",
      amountCents: 75_000n,
      type: "EXPENSE",
      status: "PAID",
      paymentMethod: "DEBIT",
      occurredAt: new Date(Date.UTC(2026, 11, 1)),
      isRecurring: false,
      installmentsCount: 1,
      idempotencyKey: `idem-${suffix}`,
    });

    // Teste de idempotencia (nao duplica)
    const [dup] = await createTransaction(user.id, {
      accountId: contaCorrente.id,
      description: "Supermercado",
      amountCents: 75_000n,
      type: "EXPENSE",
      status: "PAID",
      paymentMethod: "DEBIT",
      occurredAt: new Date(Date.UTC(2026, 11, 1)),
      isRecurring: false,
      installmentsCount: 1,
      idempotencyKey: `idem-${suffix}`,
    });
    expect(dup.id).toBe(expense.id);

    let updatedCC = await prisma.account.findUniqueOrThrow({ where: { id: contaCorrente.id } });
    expect(updatedCC.currentBalanceCents).toBe(425_000n);

    // Transferencia de R$ 500,00 entre contas proprias
    await transferBetweenAccounts(user.id, {
      fromAccountId: contaCorrente.id,
      toAccountId: poupanca.id,
      amountCents: 50_000n,
      occurredAt: new Date(Date.UTC(2026, 11, 1)),
    });

    updatedCC = await prisma.account.findUniqueOrThrow({ where: { id: contaCorrente.id } });
    const updatedPoupanca = await prisma.account.findUniqueOrThrow({ where: { id: poupanca.id } });
    expect(updatedCC.currentBalanceCents).toBe(375_000n);
    expect(updatedPoupanca.currentBalanceCents).toBe(150_000n);

    // Dashboard nao conta transferencia como receita nem despesa
    const summary = await getDashboardSummary(
      user.id,
      "custom",
      new Date(Date.UTC(2026, 11, 1, 0, 0, 0)),
      new Date(Date.UTC(2026, 11, 31, 23, 59, 59))
    );
    expect(summary.kpis.totalIncomeCents).toBe(0n);
    expect(summary.kpis.totalExpenseCents).toBe(75_000n);
    expect(summary.kpis.totalAvailableBalanceCents).toBe(525_000n);
    expect(summary.kpis.netWorthCents).toBe(525_000n);

    // Edicao de despesa para R$ 500,00 estorna R$ 250,00
    await updateTransaction(user.id, expense.id, { amountCents: 50_000n });
    updatedCC = await prisma.account.findUniqueOrThrow({ where: { id: contaCorrente.id } });
    expect(updatedCC.currentBalanceCents).toBe(400_000n);

    // Exclusao estorna os R$ 500,00 restantes
    await deleteTransaction(user.id, expense.id);
    updatedCC = await prisma.account.findUniqueOrThrow({ where: { id: contaCorrente.id } });
    expect(updatedCC.currentBalanceCents).toBe(450_000n);
  });

  it("gerencia cartao parcelado, limite disponivel, pagamento de fatura sem dupla contagem e alertas de orcamento", async () => {
    const suffix = `${Date.now()}_3`;
    const user = await registerUser({
      name: "Tester Cartao Orcamento",
      email: `card_${suffix}@vertice.test`,
      password: "SenhaForte@123",
    });
    createdUserIds.push(user.id);

    const account = await createAccount(user.id, {
      name: "Inter",
      type: "DIGITAL",
      initialBalanceCents: 500_000n, // R$ 5.000,00
      color: "#EA580C",
      icon: "landmark",
    });

    const foodCategory = await prisma.category.findFirstOrThrow({
      where: { userId: user.id, name: "Alimentacao", type: "EXPENSE" },
    });

    // Orcamento de R$ 1.000,00 para Dezembro/2026
    await upsertBudget(user.id, {
      categoryId: foodCategory.id,
      year: 2026,
      month: 12,
      limitCents: 100_000n,
    });

    // Cartao com limite de R$ 3.000,00, fecha dia 10, vence dia 17
    const card = await createCreditCard(user.id, {
      name: "Ultravioleta",
      institution: "Nubank",
      brand: "Mastercard",
      color: "#1E293B",
      limitCents: 300_000n,
      closingDay: 10,
      dueDay: 17,
    });

    // Compra de R$ 1.200,00 em 3x no dia 05/12/2026 (entra na fatura 12/2026, 01/2027, 02/2027)
    await registerCardPurchase(user.id, card.id, {
      categoryId: foodCategory.id,
      description: "Restaurante e Mercado",
      totalAmountCents: 120_000n,
      installmentsCount: 3,
      purchasedAt: new Date(Date.UTC(2026, 11, 5)),
    });

    let [cardWithLimit] = await listCreditCardsWithLimits(user.id);
    expect(cardWithLimit.availableLimitCents).toBe(180_000n); // 3.000 - 1.200

    // Despesa direta de R$ 500,00 em Alimentacao no dia 06/12/2026
    // Total em Alimentacao no mes: 400 (parcela 1) + 500 = 900 (90% do orcamento)
    await createTransaction(user.id, {
      accountId: account.id,
      categoryId: foodCategory.id,
      description: "Feira mensal",
      amountCents: 50_000n,
      type: "EXPENSE",
      status: "PAID",
      paymentMethod: "PIX",
      occurredAt: new Date(Date.UTC(2026, 11, 6)),
      isRecurring: false,
      installmentsCount: 1,
    });

    const alerts = await prisma.notification.findMany({
      where: { userId: user.id, type: "BUDGET_THRESHOLD" },
    });
    // Deve ter disparado 50%, 75% e 90%
    expect(alerts).toHaveLength(3);

    // Paga a 1a fatura (12/2026) de R$ 400,00 usando a conta bancaria
    const decStatement = cardWithLimit.statements.find(
      (s) => s.referenceYear === 2026 && s.referenceMonth === 12
    )!;
    expect(decStatement.totalCents).toBe(40_000n);

    await payCardStatement(user.id, decStatement.id, {
      accountId: account.id,
      amountCents: 40_000n,
      paidAt: new Date(Date.UTC(2026, 11, 17)),
    });

    // Limite disponivel sobe para R$ 2.200,00 (apenas 2 parcelas de 400 restam)
    [cardWithLimit] = await listCreditCardsWithLimits(user.id);
    expect(cardWithLimit.availableLimitCents).toBe(220_000n);

    // Verifica Dashboard de Dezembro/2026:
    // Despesa do mes = R$ 500 (PIX) + R$ 400 (fatura 12/2026) = R$ 900 (NUNCA R$ 1.300!)
    // Saldo em conta = R$ 5.000 - R$ 500 - R$ 400 = R$ 4.100
    // Patrimonio liquido = R$ 4.100 (conta) - R$ 800 (2 parcelas futuras) = R$ 3.300
    const summary = await getDashboardSummary(
      user.id,
      "custom",
      new Date(Date.UTC(2026, 11, 1, 0, 0, 0)),
      new Date(Date.UTC(2026, 11, 31, 23, 59, 59))
    );
    expect(summary.kpis.totalExpenseCents).toBe(90_000n);
    expect(summary.kpis.totalAvailableBalanceCents).toBe(410_000n);
    expect(summary.kpis.unpaidCreditCardTotalCents).toBe(80_000n);
    expect(summary.kpis.netWorthCents).toBe(330_000n);
  });
});