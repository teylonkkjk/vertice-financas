import { requireSession } from "@/lib/session";
import { updateGoalSchema } from "@/lib/schemas-extended";
import { deleteGoal, updateGoal } from "@/services/goal.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = updateGoalSchema.parse(await request.json());
    return jsonOk({ goal: await updateGoal(session.sub, id, data) });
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
    return jsonOk(await deleteGoal(session.sub, id));
  } catch (error) {
    return handleApiError(error);
  }
}