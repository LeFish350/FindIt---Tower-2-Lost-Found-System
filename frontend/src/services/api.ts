// =====================================================================
// services/api.ts
// Pondasi komunikasi dengan backend (publik & admin).
// =====================================================================
import type { ItemQuery } from "../types";

export const USE_MOCK: boolean = import.meta.env.VITE_USE_MOCK === "true";

export const API_BASE: string =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  "http://localhost:3000";

const TOKEN_STORAGE_KEY = "findit_admin_token";

export class ApiError extends Error {
  status: number; // 0 = tidak bisa terhubung ke server
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    /* abaikan jika storage tidak tersedia */
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* abaikan jika storage tidak tersedia */
  }
}

// Mengubah objek parameter menjadi "?a=1&b=2".
// Nilai kosong DIBUANG, karena semua filter bersifat opsional (kontrak bagian 5).
export function toQueryString(query: ItemQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

// Kirim request ke backend (mendukung GET, POST, PATCH, DELETE, JSON, dan FormData).
export async function request<T>(
  path: string,
  signalOrInit?: AbortSignal | RequestInit,
): Promise<T> {
  const init: RequestInit =
    signalOrInit && "aborted" in signalOrInit
      ? { signal: signalOrInit }
      : (signalOrInit ?? {});

  let res: Response;
  try {
    res = await fetch(API_BASE + path, init);
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(
      0,
      "Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.",
    );
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    /* balasan bukan JSON */
  }

  if (!res.ok) {
    const message =
      typeof body?.error === "string"
        ? body.error
        : `Permintaan gagal (${res.status}).`;
    throw new ApiError(res.status, message);
  }

  return body as T;
}

// Kirim request terautentikasi dengan header Authorization: Bearer <token>.
export async function authRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  try {
    return await request<T>(path, { ...init, headers });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearAuthToken();
    }
    throw err;
  }
}

// "/uploads/items/a.webp" -> "http://localhost:3000/uploads/items/a.webp"
export function resolveImageUrl(url?: string | null): string {
  if (!url || !url.trim()) return "";
  const trimmed = url.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/uploads/")) {
    return new URL(trimmed, API_BASE).href;
  }
  return trimmed;
}
