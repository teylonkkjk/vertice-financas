import { requireSession } from "@/lib/session";
import { getFinancialIntelligence } from "@/services/intelligence.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    return jsonOk(await getFinancialIntelligence(session.sub));
  } catch (error) {
    return handleApiError(error);
  }
}