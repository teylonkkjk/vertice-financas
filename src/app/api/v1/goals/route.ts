import { requireSession } from "@/lib/session";
import { createGoalSchema } from "@/lib/schemas-extended";
import { createGoal, listGoals } from "@/services/goal.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    return jsonOk({ goals: await listGoals(session.sub) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createGoalSchema.parse(await request.json());
    return jsonOk({ goal: await createGoal(session.sub, data) }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}