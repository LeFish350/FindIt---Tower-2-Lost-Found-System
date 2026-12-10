// =====================================================================
// services/api.ts
// Pondasi komunikasi dengan backend. Isinya:
//  - USE_MOCK    : true = pakai data contoh, false = pakai backend asli
//  - API_BASE    : alamat backend (default http://localhost:3000)
//  - ApiError    : error yang membawa kode HTTP + pesan dari backend
//  - request()   : fungsi kirim GET dan baca JSON
//  - resolveImageUrl() : mengubah "/uploads/..." menjadi alamat lengkap
// Format error backend: { "error": "pesan" } (kontrak bagian 9).
// =====================================================================
import type { ItemQuery } from "../types";

// Kerangka: data contoh belum ada, jadi default-nya mati.
export const USE_MOCK: boolean = import.meta.env.VITE_USE_MOCK === "true";

export const API_BASE: string =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  "http://localhost:3000";

export class ApiError extends Error {
  status: number; // 0 = tidak bisa terhubung ke server
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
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

// Kirim GET ke backend dan kembalikan JSON.
export async function request<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_BASE + path, { signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err; // dibatalkan sengaja, bukan error
    throw new ApiError(
      0,
      "Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.",
    );
  }
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* balasan bukan JSON */
  }
  if (!res.ok)
    throw new ApiError(
      res.status,
      body?.error ?? `Permintaan gagal (${res.status}).`,
    );
  return body as T;
}

// "/uploads/items/a.webp" -> "http://localhost:3000/uploads/items/a.webp"
// Alamat lengkap (http..., data:..., blob:...) dan aset bundel Vite (/src/..., /assets/...) dibiarkan apa adanya.
export function resolveImageUrl(url?: string | null): string {
  if (!url || !url.trim()) return "";
  const trimmed = url.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/uploads/")) {
    return new URL(trimmed, API_BASE).href;
  }
  return trimmed;
}