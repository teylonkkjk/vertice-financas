import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { createCategorySchema } from "@/lib/schemas";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const categories = await prisma.category.findMany({
      where: {
        userId: session.sub,
        ...(type === "INCOME" || type === "EXPENSE" ? { type } : {}),
      },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    });
    return jsonOk({ categories });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const data = createCategorySchema.parse(await request.json());
    const category = await prisma.category.create({
      data: { userId: session.sub, ...data },
    });
    return jsonOk({ category }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}