import { requireSession } from "@/lib/session";
import { createTransactionSchema } from "@/lib/schemas";
import { createTransaction, listTransactions } from "@/services/transaction.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const sp = new URL(request.url).searchParams;
    const result = await listTransactions(session.sub, {
      search: sp.get("search") ?? undefined,
      type: sp.get("type") ?? undefined,
      status: sp.get("status") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
      accountId: sp.get("accountId") ?? undefined,
      from: sp.get("from") ? new Date(sp.get("from")!) : undefined,
      to: sp.get("to") ? new Date(sp.get("to")!) : undefined,
      sortBy: (sp.get("sortBy") as "occurredAt" | "amountCents" | "dueDate") ?? "occurredAt",
      sortOrder: (sp.get("sortOrder") as "asc" | "desc") ?? "desc",
      page: sp.get("page") ? Number(sp.get("page")) : 1,
      pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : 25,
    });
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createTransactionSchema.parse(await request.json());
    const transactions = await createTransaction(session.sub, data);
    return jsonOk({ transactions }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}