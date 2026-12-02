export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  CHECKING: "Conta Corrente",
  SAVINGS: "Conta Poupanca",
  CASH: "Dinheiro em Especie",
  DIGITAL: "Conta Digital",
  INVESTMENT: "Conta de Investimentos",
  OTHER: "Outra Conta",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PIX: "PIX",
  DEBIT: "Debito",
  CREDIT_CARD: "Cartao de Credito",
  BOLETO: "Boleto",
  CASH: "Dinheiro",
  TRANSFER: "Transferencia",
  OTHER: "Outro",
};

export const TRANSACTION_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendente",
  PAID: "Pago",
  RECEIVED: "Recebido",
  OVERDUE: "Atrasado",
  CANCELLED: "Cancelado",
};

export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  INCOME: "Receita",
  EXPENSE: "Despesa",
  TRANSFER_OUT: "Transf. Saida",
  TRANSFER_IN: "Transf. Entrada",
  CARD_PAYMENT: "Pag. Fatura",
};

export const RECURRENCE_LABELS: Record<string, string> = {
  WEEKLY: "Semanal",
  BIWEEKLY: "Quinzenal",
  MONTHLY: "Mensal",
  QUARTERLY: "Trimestral",
  SEMIANNUAL: "Semestral",
  YEARLY: "Anual",
};

export const INVESTMENT_TYPE_LABELS: Record<string, string> = {
  FIXED_INCOME: "Renda Fixa",
  CDB: "CDB",
  TESOURO_DIRETO: "Tesouro Direto",
  FUND: "Fundo de Investimento",
  STOCK: "Acoes",
  FII: "Fundo Imobiliario (FII)",
  CRYPTO: "Criptomoedas",
  OTHER: "Outro Ativo",
};

export const GOAL_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  COMPLETED: "Concluida",
};

export const DEBT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Ativa",
  PAID_OFF: "Quitada",
  RENEGOTIATED: "Renegociada",
};

export const STATEMENT_STATUS_LABELS: Record<string, string> = {
  OPEN: "Aberta",
  CLOSED: "Fechada",
  PARTIALLY_PAID: "Parcialmente Paga",
  PAID: "Paga",
  OVERDUE: "Vencida",
};

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  BILL_DUE_SOON: "Vencimento Proximo",
  BILL_OVERDUE: "Conta Atrasada",
  BUDGET_THRESHOLD: "Alerta de Orcamento",
  GOAL_REACHED: "Meta Atingida",
  NEW_TRANSACTION: "Nova Movimentacao",
  CARD_STATEMENT_DUE: "Fatura Proxima",
  INCOME_EXPECTED: "Recebimento Previsto",
  SYSTEM_SECURITY: "Seguranca e Sistema",
};

export const COLOR_PALETTE = [
  "#059669",
  "#2563EB",
  "#7C3AED",
  "#820AD1",
  "#EA580C",
  "#DC2626",
  "#D97706",
  "#0891B2",
  "#DB2777",
  "#0F172A",
];
