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
  validateDate(found_at)
  const floor = parseFloor(field(body, 'floor', 2, true))
  return { name, category, description, found_location, floor, found_at }
}

// Upload admin baru lebih ketat daripada impor data historis.
export function parseNewItem(body: Record<string, unknown>): ItemInput {
  const allowed = ['name', 'category', 'description', 'found_location', 'floor', 'found_at']
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) throw new HttpError(400, `Field ${key} tidak didukung. Gunakan nama field sesuai API Contract.`)
  }
  field(body, 'floor', 2)
  return parseItem(body)
}

function validateDate(found_at: string): void {
  const date = new Date(found_at + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(found_at) || found_at.startsWith('0000') ||
      Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== found_at) {
    throw new HttpError(400, 'found_at harus berupa tanggal yang valid dalam format YYYY-MM-DD.')
  }
}

function parseFloor(rawFloor: string): number | null {
  if (rawFloor && !/^(?:[1-9]|10|11)$/.test(rawFloor)) {
    throw new HttpError(400, 'Lantai Tower 2 harus antara 1 dan 11.')
  }
  return rawFloor ? Number(rawFloor) : null
}

// PATCH tidak mengisi default untuk field yang tidak dikirim.
export function parseItemPatch(body: Record<string, unknown> = {}, hasPhoto = false): Partial<ItemInput> & { status?: 'AVAILABLE' | 'RETURNED' } {
  const patch: Partial<ItemInput> & { status?: 'AVAILABLE' | 'RETURNED' } = {}
  for (const key of Object.keys(body)) {
    switch (key) {
      case 'name': patch.name = field(body, key, 120); break
      case 'category': patch.category = field(body, key, 80); break
      case 'found_location': patch.found_location = field(body, key, 160); break
      case 'description': patch.description = field(body, key, 1000, true); break
      case 'floor': patch.floor = parseFloor(field(body, key, 2)); break
      case 'found_at': {
        const date = field(body, key, 10)
        validateDate(date)
        patch.found_at = date
        break
      }
      case 'status': {
        const status = field(body, key, 30)
        if (status !== 'AVAILABLE' && status !== 'RETURNED') {
          throw new HttpError(400, 'Status edit harus AVAILABLE atau RETURNED. Gunakan DELETE untuk arsip.')
        }
        patch.status = status
        break
      }
      default: throw new HttpError(400, `Field ${key} tidak didukung untuk edit.`)
    }
  }
  if (!hasPhoto && Object.keys(patch).length === 0) {
    throw new HttpError(400, 'Kirim minimal satu field yang akan diubah atau foto baru.')
  }
  return patch
}
