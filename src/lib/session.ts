import { cookies } from "next/headers";
import { signSessionToken, verifySessionToken, type SessionPayload } from "./token";

export const SESSION_COOKIE_NAME = "vertice_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

export async function createSessionCookie(user: {
  id: string;
  email: string;
  name: string;
}): Promise<void> {
  const token = await signSessionToken(
    { sub: user.id, email: user.email, name: user.name },
    SESSION_MAX_AGE
  );
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new AuthError("Autenticacao obrigatoria.", 401);
  }
  return session;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 401
  ) {
    super(message);
    this.name = "AuthError";
  }
}