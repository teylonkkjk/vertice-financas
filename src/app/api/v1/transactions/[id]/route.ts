import { requireSession } from "@/lib/session";
import { updateTransactionSchema } from "@/lib/schemas";
import { deleteTransaction, updateTransaction } from "@/services/transaction.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = updateTransactionSchema.parse(await request.json());
    const transaction = await updateTransaction(session.sub, id, data);
    return jsonOk({ transaction });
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
    const result = await deleteTransaction(session.sub, id);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}