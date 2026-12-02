import { z } from "zod";
import { centsInputSchema } from "./schemas";

export const investmentTypeValues = [
  "FIXED_INCOME",
  "CDB",
  "TESOURO_DIRETO",
  "FUND",
  "STOCK",
  "FII",
  "CRYPTO",
  "OTHER",
] as const;

export const createInvestmentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(investmentTypeValues),
  institution: z.string().trim().min(1).max(80),
  investedCents: centsInputSchema.refine((v) => v > 0n, "Valor investido deve ser positivo."),
  currentValueCents: centsInputSchema.refine((v) => v >= 0n, "Valor atual invalido.").optional(),
  quantity: z.coerce.number().positive().default(1),
  appliedAt: z.coerce.date(),
  reportedYieldBps: z.number().int().min(-100_000).max(1_000_000).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const updateInvestmentSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  institution: z.string().trim().min(1).max(80).optional(),
  currentValueCents: centsInputSchema.refine((v) => v >= 0n).optional(),
  quantity: z.coerce.number().positive().optional(),
  reportedYieldBps: z.number().int().min(-100_000).max(1_000_000).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const createInvestmentContributionSchema = z.object({
  amountCents: centsInputSchema.refine((v) => v !== 0n, "Valor nao pode ser zero."),
  quantity: z.coerce.number().default(0),
  occurredAt: z.coerce.date().default(() => new Date()),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  category: z.string().trim().min(1).max(60).default("Reserva"),
  targetCents: centsInputSchema.refine((v) => v > 0n, "Valor alvo deve ser positivo."),
  currentCents: centsInputSchema.refine((v) => v >= 0n).default(0n),
  deadline: z.coerce.date().optional().nullable(),
});

export const updateGoalSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  category: z.string().trim().min(1).max(60).optional(),
  targetCents: centsInputSchema.refine((v) => v > 0n).optional(),
  deadline: z.coerce.date().optional().nullable(),
  status: z.enum(["ACTIVE", "PAUSED", "COMPLETED"]).optional(),
});

export const createGoalContributionSchema = z.object({
  amountCents: centsInputSchema.refine((v) => v > 0n, "Contribuicao deve ser positiva."),
  occurredAt: z.coerce.date().default(() => new Date()),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createDebtSchema = z.object({
  name: z.string().trim().min(1).max(120),
  creditor: z.string().trim().min(1).max(100),
  originalAmountCents: centsInputSchema.refine((v) => v > 0n),
  remainingBalanceCents: centsInputSchema.refine((v) => v >= 0n).optional(),
  monthlyInterestRateBps: z.number().int().min(0).max(50_000).default(0),
  totalInstallments: z.number().int().min(1).max(600),
  installmentAmountCents: centsInputSchema.refine((v) => v > 0n),
  firstDueDate: z.coerce.date(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const createDebtPaymentSchema = z.object({
  installmentNumber: z.number().int().min(1).optional().nullable(),
  amountCents: centsInputSchema.refine((v) => v > 0n),
  principalCents: centsInputSchema.refine((v) => v >= 0n),
  interestCents: centsInputSchema.refine((v) => v >= 0n).default(0n),
  paidAt: z.coerce.date().default(() => new Date()),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const simulateDebtSchema = z.object({
  extraMonthlyPaymentCents: centsInputSchema.refine((v) => v >= 0n).default(0n),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  avatarUrl: z.string().trim().url().max(500).optional().nullable(),
  currency: z.enum(["BRL", "USD", "EUR"]).optional(),
  dateFormat: z.enum(["DD/MM/YYYY", "YYYY-MM-DD", "MM/DD/YYYY"]).optional(),
  timezone: z.string().trim().min(3).max(80).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  notificationPrefs: z.record(z.string(), z.unknown()).optional(),
  reportPrefs: z.record(z.string(), z.unknown()).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const importPreviewSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  csvContent: z.string().optional(),
  xlsxBase64: z.string().optional(),
  defaultAccountId: z.string().min(1),
}).refine(
  (v) => Boolean(v.csvContent?.trim() || v.xlsxBase64?.trim()),
  "Envie o conteudo CSV ou planilha XLSX."
);

export const importCommitSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  defaultAccountId: z.string().min(1),
  skipDuplicates: z.boolean().default(true),
  rows: z.array(
    z.object({
      description: z.string().trim().min(1).max(180),
      amountCents: centsInputSchema.refine((v) => v > 0n),
      type: z.enum(["INCOME", "EXPENSE"]),
      occurredAt: z.coerce.date(),
      categoryName: z.string().trim().max(60).optional().nullable(),
      status: z.enum(["PENDING", "PAID", "RECEIVED", "OVERDUE"]).optional(),
      paymentMethod: z.string().trim().max(30).optional(),
      notes: z.string().trim().max(500).optional().nullable(),
    })
  ),
});

export const taxCalculationSchema = z.object({
  regime: z.enum(["REGIME_REGULAR", "SIMPLES_NACIONAL"]).default("REGIME_REGULAR"),
  mode: z.enum(["AUTO", "OFFICIAL_API", "MANUAL_RATES"]).default("AUTO"),
  uf: z.string().trim().length(2).toUpperCase().default("CE"),
  municipioIbge: z.coerce.number().int().min(1000000).max(9999999).default(2304400),
  dhFatoGerador: z.string().trim().min(10).max(40).optional(),
  ncm: z.string().trim().max(12).optional().nullable(),
  nbs: z.string().trim().max(12).optional().nullable(),
  cst: z.string().trim().min(1).max(6).default("200"),
  cClassTrib: z.string().trim().min(1).max(10).default("200003"),
  baseCalculoCents: centsInputSchema.refine((v) => v > 0n, "Base de calculo deve ser positiva."),
  quantidade: z.coerce.number().positive().default(1),
  unidade: z.string().trim().min(1).max(10).default("UN"),
  aliquotasNominais: z
    .object({
      cbs: z.number().min(0).max(100).optional(),
      ibsEstadual: z.number().min(0).max(100).optional(),
      ibsMunicipal: z.number().min(0).max(100).optional(),
      impostoSeletivo: z.number().min(0).max(100).optional(),
    })
    .optional(),
});