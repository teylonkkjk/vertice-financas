import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { requireSession } from "@/lib/session";
import { AppError, handleApiError, jsonOk } from "@/lib/http";

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new AppError("Arquivo nao enviado.", 400, "MISSING_FILE");
    }
    if (file.size === 0 || file.size > MAX_SIZE_BYTES) {
      throw new AppError("O comprovante deve ter entre 1 byte e 5 MB.", 400, "INVALID_FILE_SIZE");
    }

    const ext = ALLOWED_MIME[file.type];
    if (!ext) {
      throw new AppError(
        "Formato nao suportado. Envie JPG, PNG, WEBP ou PDF.",
        400,
        "UNSUPPORTED_MEDIA_TYPE"
      );
    }

    const key = `${crypto.randomUUID()}.${ext}`;
    const userDir = path.join(process.cwd(), ".data", "attachments", session.sub);
    await fs.mkdir(userDir, { recursive: true });
    const bytes = new Uint8Array(await file.arrayBuffer());
    await fs.writeFile(path.join(userDir, key), bytes);

    return jsonOk(
      {
        attachmentKey: key,
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
