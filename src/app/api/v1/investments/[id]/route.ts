import { requireSession } from "@/lib/session";
import { updateInvestmentSchema } from "@/lib/schemas-extended";
import { deleteInvestment, updateInvestment } from "@/services/investment.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = updateInvestmentSchema.parse(await request.json());
    const investment = await updateInvestment(session.sub, id, data);
    return jsonOk({ investment });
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
    return jsonOk(await deleteInvestment(session.sub, id));
  } catch (error) {
    return handleApiError(error);
  }
}