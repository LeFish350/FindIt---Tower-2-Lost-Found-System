export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export interface ItemInput {
  name: string
  category: string
  description: string
  found_location: string
  floor: number | null
  found_at: string
}

export interface PublicItem extends ItemInput {
  id: string
  status: string
  image_url: string
}

function field(body: Record<string, unknown>, key: string, limit: number, optional = false): string {
  const value = body[key]
  if (optional && value === undefined) return ''
  if (typeof value !== 'string' || value.includes('\0') || (!optional && !value.trim()) || value.trim().length > limit) {
    throw new HttpError(400, `Periksa field ${key} (maksimal ${limit} karakter).`)
  }
  return value.trim()
}

export function parseItem(body: Record<string, unknown>): ItemInput {
  const name = field(body, 'name', 120)
  const category = field(body, 'category', 80)
  const found_location = field(body, 'found_location', 160)
  const description = field(body, 'description', 1000, true)
  const found_at = field(body, 'found_at', 10)
  const date = new Date(found_at + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(found_at) || found_at.startsWith('0000') ||
      Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== found_at) {
    throw new HttpError(400, 'found_at harus berupa tanggal yang valid dalam format YYYY-MM-DD.')
  }
  const rawFloor = field(body, 'floor', 2, true)
  if (rawFloor && !/^(?:[1-9]|10|11)$/.test(rawFloor)) {
    throw new HttpError(400, 'Lantai Tower 2 harus antara 1 dan 11.')
  }
  return { name, category, description, found_location, floor: rawFloor ? Number(rawFloor) : null, found_at }
}
