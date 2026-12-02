import { requireSession } from "@/lib/session";
import { getDashboardSummary, type DashboardPeriod } from "@/services/dashboard.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const sp = new URL(request.url).searchParams;
    const period = (sp.get("period") ?? "month") as DashboardPeriod;
    const start = sp.get("start") ? new Date(sp.get("start")!) : undefined;
    const end = sp.get("end") ? new Date(sp.get("end")!) : undefined;
    const summary = await getDashboardSummary(session.sub, period, start, end);
    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}