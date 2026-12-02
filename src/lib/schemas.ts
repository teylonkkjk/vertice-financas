import { z } from "zod";
import { parseBRLToCents } from "@/domain/finance/money";

export const centsInputSchema = z.union([
  z.bigint(),
  z.number().int(),
  z.string().min(1),
]).transform((val, ctx): bigint => {
  if (typeof val === "bigint") return val;
  if (typeof val === "number") return BigInt(val);
  if (/^-?\d+$/.test(val.trim())) return BigInt(val.trim());
  try {
    return parseBRLToCents(val);
  } catch {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Valor monetario invalido." });
    return z.NEVER;
  }
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto.").max(120),
  email: z.string().trim().toLowerCase().email("E-mail invalido."),
  password: z
    .string()
    .min(8, "A senha deve ter no minimo 8 caracteres.")
    .max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail invalido."),
  password: z.string().min(1, "Informe a senha."),
});

export const accountTypeValues = [
  "CHECKING",
  "SAVINGS",
  "CASH",
  "DIGITAL",
  "INVESTMENT",
  "OTHER",
] as const;

export const createAccountSchema = z.object({
  name: z.string().trim().min(1).max(80),
  institution: z.string().trim().max(80).optional().nullable(),
  type: z.enum(accountTypeValues),
  initialBalanceCents: centsInputSchema.default(0n),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#0F172A"),
  icon: z.string().trim().min(1).max(40).default("wallet"),
});

export const updateAccountSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  institution: z.string().trim().max(80).optional().nullable(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  isArchived: z.boolean().optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["INCOME", "EXPENSE"]),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#64748B"),
  icon: z.string().trim().min(1).max(40).default("tag"),
});

export const paymentMethodValues = [
  "PIX",
  "DEBIT",
  "CREDIT_CARD",
  "BOLETO",
  "CASH",
  "TRANSFER",
  "OTHER",
] as const;

export const transactionStatusValues = [
  "PENDING",
  "PAID",
  "RECEIVED",
  "OVERDUE",
  "CANCELLED",
] as const;

export const recurrenceFrequencyValues = [
  "WEEKLY",
  "BIWEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "SEMIANNUAL",
  "YEARLY",
] as const;

export const createTransactionSchema = z.object({
  accountId: z.string().min(1),
  categoryId: z.string().min(1).optional().nullable(),
  description: z.string().trim().min(1, "Descricao obrigatoria.").max(180),
  amountCents: centsInputSchema.refine((v) => v > 0n, "O valor deve ser maior que zero."),
  type: z.enum(["INCOME", "EXPENSE"]),
  status: z.enum(transactionStatusValues).optional(),
  paymentMethod: z.enum(paymentMethodValues).default("PIX"),
  occurredAt: z.coerce.date(),
  dueDate: z.coerce.date().optional().nullable(),
  paidAt: z.coerce.date().optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  isRecurring: z.boolean().default(false),
  recurrenceFrequency: z.enum(recurrenceFrequencyValues).optional().nullable(),
  installmentsCount: z.number().int().min(1).max(120).default(1),
  attachmentKey: z.string().trim().max(260).optional().nullable(),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
});

export const updateTransactionSchema = z.object({
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional().nullable(),
  description: z.string().trim().min(1).max(180).optional(),
  amountCents: centsInputSchema.refine((v) => v > 0n, "O valor deve ser maior que zero.").optional(),
  type: z.enum(["INCOME", "EXPENSE"]).optional(),
  status: z.enum(transactionStatusValues).optional(),
  paymentMethod: z.enum(paymentMethodValues).optional(),
  occurredAt: z.coerce.date().optional(),
  dueDate: z.coerce.date().optional().nullable(),
  paidAt: z.coerce.date().optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  attachmentKey: z.string().trim().max(260).optional().nullable(),
});

export const createTransferSchema = z.object({
  fromAccountId: z.string().min(1),
  toAccountId: z.string().min(1),
  amountCents: centsInputSchema.refine((v) => v > 0n, "O valor deve ser maior que zero."),
  occurredAt: z.coerce.date().default(() => new Date()),
  description: z.string().trim().max(180).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createCreditCardSchema = z.object({
  name: z.string().trim().min(1).max(80),
  institution: z.string().trim().min(1).max(80),
  brand: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#1E293B"),
  limitCents: centsInputSchema.refine((v) => v > 0n, "O limite deve ser maior que zero."),
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
});

export const updateCreditCardSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  institution: z.string().trim().min(1).max(80).optional(),
  brand: z.string().trim().min(1).max(40).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  limitCents: centsInputSchema.refine((v) => v > 0n, "O limite deve ser maior que zero.").optional(),
  closingDay: z.number().int().min(1).max(31).optional(),
  dueDay: z.number().int().min(1).max(31).optional(),
  isArchived: z.boolean().optional(),
});

export const createCardPurchaseSchema = z.object({
  categoryId: z.string().min(1).optional().nullable(),
  description: z.string().trim().min(1).max(180),
  totalAmountCents: centsInputSchema.refine((v) => v > 0n, "O valor deve ser maior que zero."),
  installmentsCount: z.number().int().min(1).max(48).default(1),
  purchasedAt: z.coerce.date(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const payStatementSchema = z.object({
  accountId: z.string().min(1),
  amountCents: centsInputSchema.refine((v) => v > 0n, "O valor deve ser maior que zero."),
  paidAt: z.coerce.date().default(() => new Date()),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const upsertBudgetSchema = z.object({
  categoryId: z.string().min(1),
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  limitCents: centsInputSchema.refine((v) => v > 0n, "O limite deve ser maior que zero."),
});