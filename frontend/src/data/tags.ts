// =====================================================================
// data/tags.ts
// Aturan tag sesuai API Contract v2.0 bagian "Create/edit dan tag":
// trim, lowercase, deduplikasi, maksimal 20 tag, 60 karakter per tag.
// =====================================================================

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 60;

export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export interface AddTagsResult {
  tags: string[];
  error: string | null;
}

/**
 * Menambahkan satu atau beberapa tag (dipisah koma) ke daftar saat ini.
 * Mengembalikan daftar baru tanpa memutasi input.
 */
export function addTags(current: string[], raw: string): AddTagsResult {
  const incoming = raw
    .split(",")
    .map(normalizeTag)
    .filter(Boolean);

  if (incoming.length === 0) {
    return { tags: current, error: null };
  }

  const tooLong = incoming.find((tag) => tag.length > MAX_TAG_LENGTH);
  if (tooLong) {
    return {
      tags: current,
      error: `Tag maksimal ${MAX_TAG_LENGTH} karakter: "${tooLong.slice(0, 24)}...".`,
    };
  }

  const merged = [...current];
  for (const tag of incoming) {
    if (!merged.includes(tag)) merged.push(tag);
  }

  if (merged.length > MAX_TAGS) {
    return {
      tags: current,
      error: `Maksimal ${MAX_TAGS} tag per barang.`,
    };
  }

  return { tags: merged, error: null };
}

export function tagsEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((tag, index) => tag === b[index]);
}
