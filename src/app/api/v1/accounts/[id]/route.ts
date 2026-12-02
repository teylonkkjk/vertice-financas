import { requireSession } from "@/lib/session";
import { updateAccountSchema } from "@/lib/schemas";
import { updateAccount } from "@/services/account.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const data = updateAccountSchema.parse(await request.json());
    const account = await updateAccount(session.sub, id, data);
    return jsonOk({ account });
  } catch (error) {
    return handleApiError(error);
  }
}