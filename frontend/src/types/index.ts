// =====================================================================
// types/index.ts
// Bentuk data (tipe TypeScript) yang dipakai di frontend.
// Disalin dari docs/API_CONTRACT.md bagian 3 supaya SAMA PERSIS dengan backend.
// Perhatikan: nama field memakai snake_case (found_location, image_url, ...).
// Kalau kontrak berubah, ubah file ini dulu.
// =====================================================================

// Satu barang temuan (yang boleh dilihat publik)
export interface PublicItem {
  id: string; // UUID
  name: string;
  category: string; // NAMA kategori (bukan id / slug)
  description: string; // "" kalau tidak diisi
  found_location: string;
  floor: number | null; // 1-11 atau null
  found_at: string; // tanggal "YYYY-MM-DD"
  status: string; // AVAILABLE, RETURNED, ARCHIVED, ...
  image_url: string; // path relatif, contoh "/uploads/items/xxx.webp"
}

// Informasi halaman (pagination)
export interface Pagination {
  page: number;
  limit: number;
  total: number; // jumlah hasil setelah difilter
  total_pages: number; // 0 kalau tidak ada hasil
}

// Balasan daftar barang
export interface ItemListResponse {
  data: PublicItem[];
  pagination: Pagination;
}

// Parameter pencarian. SEMUANYA OPSIONAL (kontrak bagian 5).
export interface ItemQuery {
  keyword?: string;
  category?: string;
  floor?: number;
  location?: string;
  date_from?: string; // YYYY-MM-DD
  date_to?: string; // YYYY-MM-DD
  status?: string;
  page?: number;
  limit?: number;
}

// Balasan login admin (kontrak bagian 4)
export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}
