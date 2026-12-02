import { requireSession } from "@/lib/session";
import { createCardPurchaseSchema } from "@/lib/schemas";
import { registerCardPurchase } from "@/services/credit-card.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = createCardPurchaseSchema.parse(await request.json());
    const result = await registerCardPurchase(session.sub, id, data);
    return jsonOk(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}