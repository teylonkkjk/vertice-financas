import { requireSession } from "@/lib/session";
import { getReceitaIntegrationStatus } from "@/services/tax-calculator.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    await requireSession();
    const status = await getReceitaIntegrationStatus();
    return jsonOk({ status });
  } catch (error) {
    return handleApiError(error);
  }
}
