// =====================================================================
// services/itemService.ts
// Layer pengambilan data barang untuk Homepage & Katalog.
// Otomatis beralih antara mock data dan backend API via USE_MOCK.
// =====================================================================
import { CATEGORIES, queryMockItems } from "../data/mockItems";
import type { ItemListResponse, ItemQuery } from "../types";
import { request, toQueryString, USE_MOCK } from "./api";

function hasActiveFilter(query: ItemQuery): boolean {
  return Boolean(
    query.keyword?.trim() ||
      query.category ||
      query.floor !== undefined ||
      query.location?.trim() ||
      query.date_from ||
      query.date_to ||
      query.status,
  );
}

export async function getCatalogItems(
  query: ItemQuery = {},
  signal?: AbortSignal,
): Promise<ItemListResponse> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 180));
    return queryMockItems(query);
  }

  const qs = toQueryString(query);
  const endpoint = hasActiveFilter(query)
    ? `/api/items/search${qs}`
    : `/api/items${qs}`;

  return request<ItemListResponse>(endpoint, signal);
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