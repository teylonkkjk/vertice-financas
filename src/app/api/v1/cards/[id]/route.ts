import { requireSession } from "@/lib/session";
import { updateCreditCardSchema } from "@/lib/schemas";
import { archiveOrDeleteCreditCard, updateCreditCard } from "@/services/credit-card.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = updateCreditCardSchema.parse(await request.json());
    const card = await updateCreditCard(session.sub, id, data);
    return jsonOk({ card });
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
    return jsonOk(await archiveOrDeleteCreditCard(session.sub, id));
  } catch (error) {
    return handleApiError(error);
  }
}
