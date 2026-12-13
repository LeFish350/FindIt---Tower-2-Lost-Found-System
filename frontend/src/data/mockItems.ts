// =====================================================================
// data/mockItems.ts
// Data dummy barang temuan Tower 2 ITS (API Contract v2.0).
// =====================================================================
import type {
  DashboardSummaryResponse,
  ItemListResponse,
  ItemQuery,
  ItemStatus,
  PublicItem,
} from "../types";
import dummyTumblerImg from "./dummy_tumbler.jpeg";
import dummyCasImg from "./dummy_cas.jpeg";
import dummyJaketImg from "./dummy_jaket.jpeg";

export const CATEGORIES: string[] = [
  "Botol Minum",
  "Elektronik",
  "Dokumen & Kartu",
  "Aksesoris & Pribadi",
  "Alat Tulis & Buku",
  "Lainnya",
];

export const MOCK_TAGS: string[] = [
  "tumbler",
  "hitam",
  "krem",
  "charger",
  "jaket",
  "lantai-7",
  "lab-soc",
];

const SYNONYM_MAP: Record<string, string[]> = {
  "botol minum": ["tumbler", "corkcicle", "tupperware", "locknlock", "botol"],
  tumbler: ["botol minum", "botol", "flask"],
  charger: ["cas", "casan", "adaptor", "kabel data", "type-c"],
  cas: ["charger", "adaptor", "kabel"],
  jaket: ["hoodie", "almamater", "almet", "sweater", "outer"],
  almet: ["almamater", "jaket"],
};

export const MOCK_ITEMS: PublicItem[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Tumbler Powcan 720 Ml",
    category: "Botol Minum",
    description: "Tumbler warna krem, ada penyok di bagian bawah.",
    found_location: "Ruang Kelas 702",
    floor: 7,
    found_at: "2026-12-07",
    status: "AVAILABLE",
    image_url: dummyTumblerImg,
    tags: ["tumbler", "krem", "lantai-7"],
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Charger Lightning Iphone",
    category: "Elektronik",
    description:
      "Ada aksesoris babi dan warnanya hitam, kabelnya pink tertinggal di lorong dekat 505.",
    found_location: "Lantai 5 Lorong 505",
    floor: 5,
    found_at: "2026-12-06",
    status: "RETURNED",
    image_url: dummyCasImg,
    tags: ["charger", "hitam"],
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Jaket UKM Cyber Security ITS",
    category: "Aksesoris & Pribadi",
    description: "Tertinggal di kursi belakang Lab. SOC Teknologi Informasi.",
    found_location: "Lab SOC Teknologi Informasi",
    floor: 9,
    found_at: "2026-12-08",
    status: "AVAILABLE",
    image_url: dummyJaketImg,
    tags: ["jaket", "hitam", "lab-soc"],
  },
];

function expandKeywords(rawKeyword: string): string[] {
  const normalized = rawKeyword.trim().toLowerCase();
  if (!normalized) return [];
  const terms = new Set<string>([normalized]);
  for (const [key, aliases] of Object.entries(SYNONYM_MAP)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      terms.add(key);
      aliases.forEach((alias) => terms.add(alias));
    }
  }
  return Array.from(terms);
}

export function queryMockItems(
  query: ItemQuery = {},
  isAdmin = false,
): ItemListResponse {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.max(1, query.limit ?? 12);
  const keywords = query.keyword ? expandKeywords(query.keyword) : [];

  // Publik hanya boleh melihat AVAILABLE dan RETURNED (Kontrak v2.0 Bagian 1 & 2)
  let filtered = isAdmin
    ? [...MOCK_ITEMS]
    : MOCK_ITEMS.filter(
        (item) => item.status === "AVAILABLE" || item.status === "RETURNED",
      );

  if (query.category) {
    filtered = filtered.filter(
      (item) => item.category.toLowerCase() === query.category!.toLowerCase(),
    );
  }

  if (query.floor !== undefined && query.floor !== null) {
    filtered = filtered.filter((item) => item.floor === query.floor);
  }

  if (query.location && query.location.trim() !== "") {
    const loc = query.location.trim().toLowerCase();
    filtered = filtered.filter((item) =>
      item.found_location.toLowerCase().includes(loc),
    );
  }

  if (query.date_from) {
    filtered = filtered.filter((item) => item.found_at >= query.date_from!);
  }
  if (query.date_to) {
    filtered = filtered.filter((item) => item.found_at <= query.date_to!);
  }

  if (query.status) {
    filtered = filtered.filter(
      (item) => item.status.toUpperCase() === query.status!.toUpperCase(),
    );
  }

  if (keywords.length > 0) {
    const scored = filtered
      .map((item) => {
        const nameLower = item.name.toLowerCase();
        const descLower = item.description.toLowerCase();
        const catLower = item.category.toLowerCase();
        const locLower = item.found_location.toLowerCase();
        const tagsLower = item.tags.map((t) => t.toLowerCase());

        let score = 0;
        const primary = keywords[0];

        if (nameLower === primary) score += 100;
        else if (nameLower.includes(primary)) score += 60;

        for (const term of keywords) {
          if (nameLower.includes(term)) score += 40;
          if (tagsLower.some((t) => t.includes(term))) score += 30;
          if (catLower.includes(term)) score += 25;
          if (descLower.includes(term)) score += 15;
          if (locLower.includes(term)) score += 10;
        }
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    filtered = scored.map((entry) => entry.item);
  }

  if (query.sortBy) {
    filtered = [...filtered].sort((a, b) => {
      if (query.sortBy === "newest") {
        return b.found_at.localeCompare(a.found_at) || a.id.localeCompare(b.id);
      }
      if (query.sortBy === "oldest") {
        return a.found_at.localeCompare(b.found_at) || a.id.localeCompare(b.id);
      }
      if (query.sortBy === "name_asc") {
        return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
      }
      return 0;
    });
  }

  const total = filtered.length;
  const total_pages = total === 0 ? 0 : Math.ceil(total / limit);
  const start = (page - 1) * limit;
  const data = filtered.slice(start, start + limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      total_pages,
    },
  };
}

export function getMockItemById(
  id: string,
  isAdmin = false,
): PublicItem | undefined {
  return MOCK_ITEMS.find(
    (item) =>
      item.id === id &&
      (isAdmin || item.status === "AVAILABLE" || item.status === "RETURNED"),
  );
}

export function createMockItem(input: {
  name: string;
  category: string;
  description: string;
  found_location: string;
  floor: number | null;
  found_at: string;
  image_url: string;
  tags?: string[];
}): PublicItem {
  const created: PublicItem = {
    id: crypto.randomUUID(),
    status: "REPORTED",
    tags: input.tags ?? [],
    name: input.name,
    category: input.category,
    description: input.description,
    found_location: input.found_location,
    floor: input.floor,
    found_at: input.found_at,
    image_url: input.image_url,
  };
  MOCK_ITEMS.unshift(created);
  return created;
}

export function updateMockItem(
  id: string,
  patch: Partial<Omit<PublicItem, "id">>,
): PublicItem | undefined {
  const idx = MOCK_ITEMS.findIndex((item) => item.id === id);
  if (idx === -1) return undefined;
  MOCK_ITEMS[idx] = { ...MOCK_ITEMS[idx], ...patch };
  return MOCK_ITEMS[idx];
}

export function getMockDashboardSummary(): DashboardSummaryResponse {
  const by_status: Record<ItemStatus, number> = {
    REPORTED: 0,
    AVAILABLE: 0,
    REJECTED: 0,
    RETURNED: 0,
    ARCHIVED: 0,
  };
  const catMap = new Map<string, number>();

  for (const item of MOCK_ITEMS) {
    by_status[item.status] = (by_status[item.status] ?? 0) + 1;
    catMap.set(item.category, (catMap.get(item.category) ?? 0) + 1);
  }

  return {
    total: MOCK_ITEMS.length,
    by_status,
    by_category: Array.from(catMap.entries()).map(([category, count]) => ({
      category,
      count,
    })),
    recent_logs: [],
  };
}