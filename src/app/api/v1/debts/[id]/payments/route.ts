import { requireSession } from "@/lib/session";
import { createDebtPaymentSchema } from "@/lib/schemas-extended";
import { recordDebtPayment } from "@/services/debt.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = createDebtPaymentSchema.parse(await request.json());
    return jsonOk(await recordDebtPayment(session.sub, id, data), 201);
  } catch (error) {
    return handleApiError(error);
  }
}