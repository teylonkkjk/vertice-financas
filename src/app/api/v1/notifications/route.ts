import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireSession();
    const notifications = await prisma.notification.findMany({
      where: { userId: session.sub },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return jsonOk({ notifications });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession();
    const body = (await request.json()) as { id?: string; markAllRead?: boolean };
    if (body.markAllRead) {
      await prisma.notification.updateMany({
        where: { userId: session.sub, isRead: false },
        data: { isRead: true },
      });
    } else if (body.id) {
      await prisma.notification.updateMany({
        where: { id: body.id, userId: session.sub },
        data: { isRead: true },
      });
    }
    return jsonOk({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await requireSession();
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      deleteAllRead?: boolean;
    };
    if (body.deleteAllRead) {
      await prisma.notification.deleteMany({
        where: { userId: session.sub, isRead: true },
      });
    } else if (body.id) {
      await prisma.notification.deleteMany({
        where: { id: body.id, userId: session.sub },
      });
    }
    return jsonOk({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
