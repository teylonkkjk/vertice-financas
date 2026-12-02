import { requireSession } from "@/lib/session";
import { createAccountSchema } from "@/lib/schemas";
import { createAccount, listAccounts } from "@/services/account.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(request.url);
    const includeArchived = searchParams.get("includeArchived") === "true";
    const accounts = await listAccounts(session.sub, includeArchived);
    return jsonOk({ accounts });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createAccountSchema.parse(await request.json());
    const account = await createAccount(session.sub, data);
    return jsonOk({ account }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}