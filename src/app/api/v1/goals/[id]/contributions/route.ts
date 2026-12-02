import { requireSession } from "@/lib/session";
import { createGoalContributionSchema } from "@/lib/schemas-extended";
import { addGoalContribution } from "@/services/goal.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = createGoalContributionSchema.parse(await request.json());
    return jsonOk(await addGoalContribution(session.sub, id, data), 201);
  } catch (error) {
    return handleApiError(error);
  }
}