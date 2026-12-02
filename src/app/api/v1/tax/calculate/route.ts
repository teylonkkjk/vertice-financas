import { requireSession } from "@/lib/session";
import { taxCalculationSchema } from "@/lib/schemas-extended";
import { calculateTaxOperation } from "@/services/tax-calculator.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    await requireSession();
    const data = taxCalculationSchema.parse(await request.json());
    const result = await calculateTaxOperation(data);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
