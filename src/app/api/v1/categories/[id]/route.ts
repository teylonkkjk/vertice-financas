import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { AppError, handleApiError, jsonOk } from "@/lib/http";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const existing = await prisma.category.findFirst({
      where: { id, userId: session.sub },
    });
    if (!existing) {
      throw new AppError("Categoria nao encontrada.", 404, "NOT_FOUND");
    }
    await prisma.category.delete({ where: { id: existing.id } });
    return jsonOk({ deletedId: existing.id });
  } catch (error) {
    return handleApiError(error);
  }
}
