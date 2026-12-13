// =====================================================================
// types/index.ts
// Bentuk data (tipe TypeScript) yang dipakai di frontend.
// API Contract v2.0 (Sprint Brief Compliance).
// =====================================================================

export type ItemStatus =
  | "REPORTED"
  | "AVAILABLE"
  | "REJECTED"
  | "RETURNED"
  | "ARCHIVED";

export type ItemSortBy = "newest" | "oldest" | "name_asc";

// Satu barang temuan (publik & admin)
export interface PublicItem {
  id: string; // UUID
  name: string;
  category: string; // NAMA kategori (bukan id / slug)
  description: string; // "" kalau tidak diisi
  found_location: string;
  floor: number | null; // 1-11 atau null
  found_at: string; // tanggal "YYYY-MM-DD"
  status: ItemStatus;
  image_url: string; // path relatif, contoh "/uploads/items/xxx.webp"
  tags: string[]; // nama tag, [] bila kosong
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

// Parameter pencarian. SEMUANYA OPSIONAL.
export interface ItemQuery {
  keyword?: string;
  category?: string;
  floor?: number;
  location?: string;
  date_from?: string; // YYYY-MM-DD
  date_to?: string; // YYYY-MM-DD
  status?: string;
  sortBy?: ItemSortBy;
  page?: number;
  limit?: number;
}

// Payload verifikasi laporan (PATCH /api/items/:id/verify)
export interface VerifyItemPayload {
  action: "APPROVE" | "REJECT";
  note?: string;
}

// Payload serah-terima barang (POST /api/items/:id/claim)
export interface ClaimItemPayload {
  claimant_name: string;
  claimant_contact: string;
  proof_description: string;
}

// Ringkasan Dashboard Admin (GET /api/admin/dashboard/summary)
export interface DashboardCategoryCount {
  category: string;
  count: number;
}

export interface DashboardLogItem {
  id: string;
  item_id: string;
  item_name: string;
  action: string;
  status_from: string | null;
  status_to: string | null;
  created_at: string;
}

export interface DashboardSummaryResponse {
  total: number;
  by_status: Record<ItemStatus, number>;
  by_category: DashboardCategoryCount[];
  recent_logs: DashboardLogItem[];
}

// Balasan login admin
export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}