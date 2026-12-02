import { registerSchema } from "@/lib/schemas";
import { registerUser } from "@/services/auth.service";
import { createSessionCookie } from "@/lib/session";
import { checkRateLimit } from "@/lib/rate-limit";
import { AppError, getClientIp, handleApiError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`register:${ip}`, 10, 60_000).allowed) {
      throw new AppError("Muitas tentativas. Aguarde um minuto.", 429, "RATE_LIMITED");
    }

    const body = await request.json();
    const data = registerSchema.parse(body);
    const user = await registerUser({ ...data, ipAddress: ip });
    await createSessionCookie(user);
    return jsonOk({ user }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}