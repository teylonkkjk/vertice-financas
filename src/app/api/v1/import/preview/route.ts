import { requireSession } from "@/lib/session";
import { importPreviewSchema } from "@/lib/schemas-extended";
import { previewSpreadsheetImport } from "@/services/import-export.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = importPreviewSchema.parse(await request.json());
    return jsonOk(await previewSpreadsheetImport(session.sub, data));
  } catch (error) {
    return handleApiError(error);
  }
}
