import { requireSession } from "@/lib/session";
import { createCreditCardSchema } from "@/lib/schemas";
import { createCreditCard, listCreditCardsWithLimits } from "@/services/credit-card.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    const cards = await listCreditCardsWithLimits(session.sub);
    return jsonOk({ cards });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createCreditCardSchema.parse(await request.json());
    const card = await createCreditCard(session.sub, data);
    return jsonOk({ card }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}