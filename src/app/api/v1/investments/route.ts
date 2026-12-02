import { requireSession } from "@/lib/session";
import { createInvestmentSchema } from "@/lib/schemas-extended";
import { createInvestment, listInvestments } from "@/services/investment.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    return jsonOk(await listInvestments(session.sub));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createInvestmentSchema.parse(await request.json());
    const investment = await createInvestment(session.sub, data);
    return jsonOk({ investment }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}