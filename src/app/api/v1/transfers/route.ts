import { requireSession } from "@/lib/session";
import { createTransferSchema } from "@/lib/schemas";
import { transferBetweenAccounts } from "@/services/account.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createTransferSchema.parse(await request.json());
    const transfer = await transferBetweenAccounts(session.sub, data);
    return jsonOk({ transfer }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}