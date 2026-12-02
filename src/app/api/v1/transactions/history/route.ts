import { requireSession } from "@/lib/session";
import { listTransactionAuditLogs } from "@/services/transaction.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const sp = new URL(request.url).searchParams;
    const limit = Number(sp.get("limit") ?? 30);
    const logs = await listTransactionAuditLogs(session.sub, Number.isFinite(limit) ? limit : 30);
    return jsonOk({ logs });
  } catch (error) {
    return handleApiError(error);
  }
}
