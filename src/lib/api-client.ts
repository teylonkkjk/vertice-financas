export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  if (response.status === 401 && typeof window !== "undefined") {
    const isAuthRoute = window.location.pathname.startsWith("/login") || window.location.pathname.startsWith("/register");
    if (!isAuthRoute) {
      window.location.replace("/login");
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const firstIssue = Array.isArray(data?.issues) && data.issues[0]?.message
      ? ` ${data.issues[0].message}`
      : "";
    throw new ApiClientError(
      (data?.error || "Erro na requisicao.") + firstIssue,
      response.status,
      data?.code
    );
  }

  return data as T;
}