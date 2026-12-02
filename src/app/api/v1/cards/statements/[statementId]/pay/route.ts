import { requireSession } from "@/lib/session";
import { payStatementSchema } from "@/lib/schemas";
import { payCardStatement } from "@/services/credit-card.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ statementId: string }> }
) {
  try {
    const session = await requireSession();
    const { statementId } = await context.params;
    const data = payStatementSchema.parse(await request.json());
    const result = await payCardStatement(session.sub, statementId, data);
    return jsonOk(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}