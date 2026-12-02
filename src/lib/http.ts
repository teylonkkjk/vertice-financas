import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AuthError } from "./session";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = "BAD_REQUEST"
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function jsonOk(data: unknown, status = 200): NextResponse {
  const body = JSON.stringify(data, (_key, value) =>
    typeof value === "bigint" ? value.toString() : value
  );
  return new NextResponse(body, {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export function handleApiError(error: unknown): NextResponse {
  if (
    error &&
    typeof error === "object" &&
    "digest" in error &&
    (error as { digest?: string }).digest === "HANGING_PROMISE_REJECTION"
  ) {
    throw error;
  }
  if (error instanceof AuthError) {
    return jsonOk({ error: error.message, code: "UNAUTHORIZED" }, error.statusCode);
  }
  if (error instanceof AppError) {
    return jsonOk({ error: error.message, code: error.code }, error.statusCode);
  }
  if (error instanceof ZodError) {
    return jsonOk(
      {
        error: "Dados invalidos.",
        code: "VALIDATION_ERROR",
        issues: error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      422
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return jsonOk({ error: "Registro duplicado.", code: "CONFLICT" }, 409);
    }
    if (error.code === "P2025") {
      return jsonOk({ error: "Registro nao encontrado.", code: "NOT_FOUND" }, 404);
    }
  }

  console.error("[API_ERROR]", error);
  return jsonOk({ error: "Erro interno do servidor.", code: "INTERNAL_ERROR" }, 500);
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "127.0.0.1"
  );
}