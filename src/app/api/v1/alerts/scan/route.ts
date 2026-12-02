import { requireSession } from "@/lib/session";
import { scanFinancialAlerts } from "@/services/settings.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST() {
  try {
    const session = await requireSession();
    return jsonOk(await scanFinancialAlerts(session.sub));
  } catch (error) {
    return handleApiError(error);
  }
}