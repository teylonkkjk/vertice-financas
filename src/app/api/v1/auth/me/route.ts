import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    const user = await prisma.user.findUnique({
      where: { id: session.sub },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        currency: true,
        locale: true,
        dateFormat: true,
        timezone: true,
        theme: true,
        notificationPrefs: true,
        reportPrefs: true,
        createdAt: true,
      },
    });
    return jsonOk({ user });
  } catch (error) {
    return handleApiError(error);
  }
}