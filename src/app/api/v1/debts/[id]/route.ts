import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { AppError, handleApiError, jsonOk } from "@/lib/http";
import { z } from "zod";
import { centsInputSchema } from "@/lib/schemas";

const updateDebtSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  creditor: z.string().trim().min(1).max(100).optional(),
  monthlyInterestRateBps: z.number().int().min(0).max(50_000).optional(),
  installmentAmountCents: centsInputSchema.refine((v) => v > 0n).optional(),
  status: z.enum(["ACTIVE", "PAID_OFF", "RENEGOTIATED"]).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = updateDebtSchema.parse(await request.json());
    const existing = await prisma.debt.findFirst({ where: { id, userId: session.sub } });
    if (!existing) {
      throw new AppError("Divida nao encontrada.", 404, "NOT_FOUND");
    }
    const debt = await prisma.debt.update({ where: { id: existing.id }, data });
    return jsonOk({ debt });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const existing = await prisma.debt.findFirst({ where: { id, userId: session.sub } });
    if (!existing) {
      throw new AppError("Divida nao encontrada.", 404, "NOT_FOUND");
    }
    await prisma.debt.delete({ where: { id: existing.id } });
    return jsonOk({ deletedId: existing.id });
  } catch (error) {
    return handleApiError(error);
  }
}
