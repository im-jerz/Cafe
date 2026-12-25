export type CasherAccount = {
  id: string;
  name: string;
  username: string;
  password: string;
  role: string;
  status: "Active" | "Archived";
  createdAt?: string;
  updatedAt?: string;
};

export type CasherAccountInput = {
  name: string;
  username: string;
  password: string;
  role?: string;
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (data && (data.message || data.error)) || "Request failed.";
    const err = new Error(typeof message === "string" ? message : "Request failed.") as Error & { errors?: Record<string, string> };
    if (data && data.errors && typeof data.errors === "object") err.errors = data.errors as Record<string, string>;
    throw err;
  }
  return data as T;
}

export async function fetchCasherAccounts(): Promise<CasherAccount[]> {
  const data = await request<CasherAccount[] | { items: CasherAccount[] }>("/api/casher-account");
  return Array.isArray(data) ? data : [];
}

export async function createCasherAccount(input: CasherAccountInput) {
  return request<{ ok: true; account: CasherAccount }>("/api/casher-account", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateCasherAccount(id: string, input: CasherAccountInput) {
  return request<{ ok: true; account: CasherAccount }>(`/api/casher-account/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function archiveCasherAccount(id: string) {
  return request<{ ok: true; account: CasherAccount }>(`/api/casher-account/${encodeURIComponent(id)}/archive`, {
    method: "PATCH",
  });
}

export async function restoreCasherAccount(id: string) {
  return request<{ ok: true; account: CasherAccount }>(`/api/casher-account/${encodeURIComponent(id)}/restore`, {
    method: "PATCH",
  });
}

export async function deleteCasherAccount(id: string) {
  return request<{ ok: true; account: CasherAccount }>(`/api/casher-account/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
