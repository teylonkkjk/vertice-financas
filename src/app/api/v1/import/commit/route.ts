import { requireSession } from "@/lib/session";
import { importCommitSchema } from "@/lib/schemas-extended";
import { commitCsvImport } from "@/services/import-export.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = importCommitSchema.parse(await request.json());
    return jsonOk({ batch: await commitCsvImport(session.sub, data) }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}