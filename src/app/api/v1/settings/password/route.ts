import { requireSession } from "@/lib/session";
import { changePasswordSchema } from "@/lib/schemas-extended";
import { changeUserPassword } from "@/services/settings.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = changePasswordSchema.parse(await request.json());
    return jsonOk(
      await changeUserPassword(session.sub, data.currentPassword, data.newPassword)
    );
  } catch (error) {
    return handleApiError(error);
  }
}