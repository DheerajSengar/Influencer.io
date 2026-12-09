const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface ApiRequestOptions extends RequestInit {
  token?: string;
  devUser?: {
    uid: string;
    email: string;
    name: string;
  };
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { token, devUser, headers, ...rest } = options;

  const requestHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string>),
  };

  if (token) {
    requestHeaders["Authorization"] = `Bearer ${token}`;
  } else if (devUser) {
    requestHeaders["x-dev-uid"] = devUser.uid;
    requestHeaders["x-dev-email"] = devUser.email;
    requestHeaders["x-dev-name"] = devUser.name;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: requestHeaders,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error ?? `Request failed with status ${response.status}`);
  }

  return response.json() as Promise<T>;
}
