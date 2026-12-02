import { requireSession } from "@/lib/session";
import { updateProfileSchema } from "@/lib/schemas-extended";
import { updateUserProfile } from "@/services/settings.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function PATCH(request: Request) {
  try {
    const session = await requireSession();
    const data = updateProfileSchema.parse(await request.json());
    return jsonOk({ user: await updateUserProfile(session.sub, data) });
  } catch (error) {
    return handleApiError(error);
  }
}