import { requireSession } from "@/lib/session";
import { fetchReceitaOpenData } from "@/services/tax-calculator.service";
import { AppError, handleApiError, jsonOk } from "@/lib/http";

const ALLOWED_RESOURCES = new Set([
  "aliquota-uniao",
  "aliquota-uf",
  "aliquota-municipio",
  "situacoes-tributarias",
  "ncm",
  "nbs",
  "simples-atividades",
]);

export async function GET(request: Request) {
  try {
    await requireSession();
    const sp = new URL(request.url).searchParams;
    const resource = sp.get("resource") ?? "";
    if (!ALLOWED_RESOURCES.has(resource)) {
      throw new AppError("Recurso de dados abertos invalido.", 400, "INVALID_RESOURCE");
    }

    const query: Record<string, string> = {};
    for (const [k, v] of sp.entries()) {
      if (k !== "resource" && v) query[k] = v;
    }

    const data = await fetchReceitaOpenData(
      resource as Parameters<typeof fetchReceitaOpenData>[0],
      query
    );
    return jsonOk({ resource, data });
  } catch (error) {
    return handleApiError(error);
  }
}
