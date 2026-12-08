// =====================================================================
// data/mockItems.ts
// Data dummy barang temuan Tower 2 ITS (3 item sesuai denah Tower 2).
// =====================================================================
import type { ItemListResponse, ItemQuery, PublicItem } from "../types";

export const CATEGORIES: string[] = [
  "Botol Minum",
  "Elektronik",
  "Dokumen & Kartu",
  "Aksesoris & Pribadi",
  "Alat Tulis & Buku",
  "Lainnya",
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
    name: "Tumbler Corkcicle Hitam Doff 475ml",
    category: "Botol Minum",
    description: "Tumbler warna hitam polos, ada stiker kecil di bagian bawah.",
    found_location: "Ruang Kelas 702",
    floor: 7,
    found_at: "2026-12-07",
    status: "AVAILABLE",
    image_url: "",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Charger Laptop Lenovo Type-C 65W",
    category: "Elektronik",
    description: "Adaptor charger warna hitam tertinggal di stopkontak meja tengah.",
    found_location: "Area Belajar Lantai 5",
    floor: 5,
    found_at: "2026-12-06",
    status: "RETURNED",
    image_url: "",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Jaket Almamater ITS Ukuran L",
    category: "Aksesoris & Pribadi",
    description: "Tertinggal di kursi barisan tengah sisi kanan setelah seminar.",
    found_location: "Auditorium Lantai 11",
    floor: 11,
    found_at: "2026-12-08",
    status: "AVAILABLE",
    image_url: "",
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

export function queryMockItems(query: ItemQuery = {}): ItemListResponse {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.max(1, query.limit ?? 6);
  const keywords = query.keyword ? expandKeywords(query.keyword) : [];

  let filtered = MOCK_ITEMS.filter((item) => item.status !== "ARCHIVED");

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

        let score = 0;
        const primary = keywords[0];

        if (nameLower === primary) score += 100;
        else if (nameLower.includes(primary)) score += 60;

        for (const term of keywords) {
          if (nameLower.includes(term)) score += 40;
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