import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { AppError, handleApiError } from "@/lib/http";

const KEY_PATTERN = /^[a-f0-9-]+\.(jpg|jpeg|png|webp|pdf)$/i;
const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> }
) {
  try {
    const session = await requireSession();
    const { key } = await context.params;
    if (!KEY_PATTERN.test(key)) {
      throw new AppError("Chave de anexo invalida.", 400, "INVALID_KEY");
    }

    const filePath = path.join(process.cwd(), ".data", "attachments", session.sub, key);
    let data: Buffer;
    try {
      data = await fs.readFile(filePath);
    } catch {
      throw new AppError("Comprovante nao encontrado.", 404, "NOT_FOUND");
    }

    const ext = key.split(".").pop()?.toLowerCase() ?? "bin";
    const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";

    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${key}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
