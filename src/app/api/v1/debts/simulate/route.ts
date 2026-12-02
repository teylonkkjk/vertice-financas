import { requireSession } from "@/lib/session";
import { simulateDebtSchema } from "@/lib/schemas-extended";
import { simulateUserDebts } from "@/services/debt.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = simulateDebtSchema.parse(await request.json());
    return jsonOk(await simulateUserDebts(session.sub, data.extraMonthlyPaymentCents));
  } catch (error) {
    return handleApiError(error);
  }
}