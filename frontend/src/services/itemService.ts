// =====================================================================
// services/itemService.ts
// Layer komunikasi data barang untuk halaman publik & admin.
// API Contract v2.0 (Sprint Brief Compliance).
// =====================================================================
import {
  CATEGORIES,
  MOCK_TAGS,
  createMockItem,
  getMockDashboardSummary,
  getMockItemById,
  queryMockItems,
  updateMockItem,
} from "../data/mockItems";
import type {
  ClaimItemPayload,
  DashboardSummaryResponse,
  ItemListResponse,
  ItemQuery,
  ItemStatus,
  PublicItem,
  VerifyItemPayload,
} from "../types";
import { mockImageUrl } from "../data/mockImage";
import { ApiError, USE_MOCK, authRequest, request, toQueryString } from "./api";

function hasActiveFilter(query: ItemQuery): boolean {
  return Boolean(
    query.keyword?.trim() ||
      query.category ||
      query.floor !== undefined ||
      query.location?.trim() ||
      query.date_from ||
      query.date_to ||
      query.status ||
      query.sortBy,
  );
}

export async function getCatalogItems(
  query: ItemQuery = {},
  signal?: AbortSignal,
): Promise<ItemListResponse> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 180));
    return queryMockItems(query, false);
  }

  const qs = toQueryString(query);
  const endpoint = hasActiveFilter(query)
    ? `/api/items/search${qs}`
    : `/api/items${qs}`;

  return request<ItemListResponse>(endpoint, signal);
}

export async function getItemDetail(
  id: string,
  signal?: AbortSignal,
): Promise<PublicItem> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const found = getMockItemById(id, false);
    if (!found) {
      throw new ApiError(404, "Barang tidak ditemukan.");
    }
    return found;
  }

  return request<PublicItem>(`/api/items/${encodeURIComponent(id)}`, signal);
}

export async function getAdminItems(
  query: ItemQuery = {},
  signal?: AbortSignal,
): Promise<ItemListResponse> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    return queryMockItems(query, true);
  }

  const qs = toQueryString(query);
  return authRequest<ItemListResponse>(`/api/admin/items${qs}`, { signal });
}

export async function getAdminItemById(
  id: string,
  signal?: AbortSignal,
): Promise<PublicItem> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const found = getMockItemById(id, true);
    if (!found) {
      throw new ApiError(404, "Barang tidak ditemukan.");
    }
    return found;
  }

  return authRequest<PublicItem>(
    `/api/admin/items/${encodeURIComponent(id)}`,
    { signal },
  );
}

export async function createItem(formData: FormData): Promise<PublicItem> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const photo = formData.get("photo");
    const imageUrl =
      photo instanceof File ? await mockImageUrl(photo) : "";
    let tags: string[] = [];
    const rawTags = formData.get("tags");
    if (typeof rawTags === "string" && rawTags.trim()) {
      try {
        const parsed = JSON.parse(rawTags);
        if (Array.isArray(parsed)) tags = parsed.map(String);
      } catch {
        /* abaikan malformed di mock */
      }
    }
    return createMockItem({
      name: String(formData.get("name") ?? ""),
      category: String(formData.get("category") ?? ""),
      description: String(formData.get("description") ?? ""),
      found_location: String(formData.get("found_location") ?? ""),
      floor: formData.get("floor") ? Number(formData.get("floor")) : null,
      found_at: String(formData.get("found_at") ?? ""),
      image_url: imageUrl,
      tags,
    });
  }

  return authRequest<PublicItem>("/api/items", {
    method: "POST",
    body: formData,
  });
}

export async function updateItem(
  id: string,
  formData: FormData,
): Promise<PublicItem> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const current = getMockItemById(id, true);
    if (!current) throw new ApiError(404, "Barang tidak ditemukan.");
    if (current.status !== "REPORTED" && current.status !== "AVAILABLE") {
      throw new ApiError(409, "Status barang saat ini tidak dapat diedit.");
    }
    const patch: Partial<Omit<PublicItem, "id">> = {};
    if (formData.has("name")) patch.name = String(formData.get("name"));
    if (formData.has("category"))
      patch.category = String(formData.get("category"));
    if (formData.has("description"))
      patch.description = String(formData.get("description"));
    if (formData.has("found_location"))
      patch.found_location = String(formData.get("found_location"));
    if (formData.has("floor"))
      patch.floor = Number(formData.get("floor")) || null;
    if (formData.has("found_at"))
      patch.found_at = String(formData.get("found_at"));
    if (formData.has("tags")) {
      const rawTags = String(formData.get("tags"));
      try {
        const parsed = JSON.parse(rawTags);
        if (Array.isArray(parsed)) patch.tags = parsed.map(String);
      } catch {
        /* abaikan */
      }
    }
    const photo = formData.get("photo");
    if (photo instanceof File) {
      patch.image_url = await mockImageUrl(photo);
    }
    return updateMockItem(id, patch)!;
  }

  return authRequest<PublicItem>(`/api/items/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: formData,
  });
}

export async function verifyItem(
  id: string,
  payload: VerifyItemPayload,
): Promise<PublicItem> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const current = getMockItemById(id, true);
    if (!current) throw new ApiError(404, "Barang tidak ditemukan.");
    if (current.status !== "REPORTED") {
      throw new ApiError(409, "Hanya barang REPORTED yang dapat diverifikasi.");
    }
    const nextStatus: ItemStatus =
      payload.action === "APPROVE" ? "AVAILABLE" : "REJECTED";
    return updateMockItem(id, { status: nextStatus })!;
  }

  return authRequest<PublicItem>(
    `/api/items/${encodeURIComponent(id)}/verify`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export async function claimItem(
  id: string,
  payload: ClaimItemPayload,
): Promise<PublicItem> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const current = getMockItemById(id, true);
    if (!current) throw new ApiError(404, "Barang tidak ditemukan.");
    if (current.status !== "AVAILABLE") {
      throw new ApiError(409, "Barang tidak tersedia untuk diserahkan.");
    }
    return updateMockItem(id, { status: "RETURNED" })!;
  }

  return authRequest<PublicItem>(
    `/api/items/${encodeURIComponent(id)}/claim`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export async function archiveItem(id: string): Promise<PublicItem> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const current = getMockItemById(id, true);
    if (!current) throw new ApiError(404, "Barang tidak ditemukan.");
    if (
      current.status !== "RETURNED" &&
      current.status !== "REJECTED" &&
      current.status !== "ARCHIVED"
    ) {
      throw new ApiError(
        409,
        "Hanya barang RETURNED atau REJECTED yang dapat diarsipkan.",
      );
    }
    return updateMockItem(id, { status: "ARCHIVED" })!;
  }

  return authRequest<PublicItem>(`/api/items/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function getCategories(signal?: AbortSignal): Promise<string[]> {
  if (USE_MOCK) {
    return CATEGORIES;
  }
  try {
    const res = await request<{ data: string[] }>("/api/categories", signal);
    return res.data && res.data.length > 0 ? res.data : CATEGORIES;
  } catch {
    return CATEGORIES;
  }
}

export async function getAdminTags(signal?: AbortSignal): Promise<string[]> {
  if (USE_MOCK) {
    return MOCK_TAGS;
  }
  const res = await authRequest<{ data: string[] }>("/api/admin/tags", {
    signal,
  });
  return res.data ?? [];
}

export async function getDashboardSummary(
  signal?: AbortSignal,
): Promise<DashboardSummaryResponse> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    return getMockDashboardSummary();
  }
  return authRequest<DashboardSummaryResponse>("/api/admin/dashboard/summary", {
    signal,
  });
}