import { requireSession } from "@/lib/session";
import { createInvestmentContributionSchema } from "@/lib/schemas-extended";
import { addInvestmentContribution } from "@/services/investment.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = createInvestmentContributionSchema.parse(await request.json());
    return jsonOk(await addInvestmentContribution(session.sub, id, data), 201);
  } catch (error) {
    return handleApiError(error);
  }
}