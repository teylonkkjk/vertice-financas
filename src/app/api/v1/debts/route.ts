import { requireSession } from "@/lib/session";
import { createDebtSchema } from "@/lib/schemas-extended";
import { createDebt, listDebts } from "@/services/debt.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    return jsonOk(await listDebts(session.sub));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createDebtSchema.parse(await request.json());
    return jsonOk({ debt: await createDebt(session.sub, data) }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}