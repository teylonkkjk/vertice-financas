import { loginSchema } from "@/lib/schemas";
import { authenticateUser } from "@/services/auth.service";
import { createSessionCookie } from "@/lib/session";
import { checkRateLimit } from "@/lib/rate-limit";
import { AppError, getClientIp, handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`login:${ip}`, 15, 60_000).allowed) {
      throw new AppError("Muitas tentativas de login. Aguarde um minuto.", 429, "RATE_LIMITED");
    }

    const body = await request.json();
    const data = loginSchema.parse(body);
    const user = await authenticateUser({ ...data, ipAddress: ip });
    await createSessionCookie(user);
    return jsonOk({ user });
  } catch (error) {
    return handleApiError(error);
  }
}