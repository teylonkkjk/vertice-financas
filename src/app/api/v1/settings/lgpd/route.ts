import { clearSessionCookie, requireSession } from "@/lib/session";
import { exportFullUserBackup } from "@/services/import-export.service";
import { deleteUserAccountLGPD } from "@/services/settings.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    return jsonOk(await exportFullUserBackup(session.sub));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    const session = await requireSession();
    await deleteUserAccountLGPD(session.sub);
    await clearSessionCookie();
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}