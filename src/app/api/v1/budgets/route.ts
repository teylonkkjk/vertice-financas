import { requireSession } from "@/lib/session";
import { upsertBudgetSchema } from "@/lib/schemas";
import { listBudgetsWithUsage, upsertBudget } from "@/services/budget.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const sp = new URL(request.url).searchParams;
    const now = new Date();
    const year = Number(sp.get("year") ?? now.getUTCFullYear());
    const month = Number(sp.get("month") ?? now.getUTCMonth() + 1);
    const budgets = await listBudgetsWithUsage(session.sub, year, month);
    return jsonOk({ budgets });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = upsertBudgetSchema.parse(await request.json());
    const budget = await upsertBudget(session.sub, data);
    return jsonOk({ budget }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}