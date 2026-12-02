import { requireSession } from "@/lib/session";
import { exportFullUserBackup, restoreUserBackup } from "@/services/import-export.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    const backup = await exportFullUserBackup(session.sub);
    return jsonOk(backup);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await request.json();
    const summary = await restoreUserBackup(session.sub, body);
    return jsonOk({ restored: summary }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
