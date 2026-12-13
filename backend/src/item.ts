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

export const ITEM_STATUSES = ['REPORTED', 'AVAILABLE', 'REJECTED', 'RETURNED', 'ARCHIVED'] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export const MAX_TAGS = 20
export const MAX_TAG_LENGTH = 60

export interface NewItem extends ItemInput {
  tags: string[]
}

export interface PublicItem extends ItemInput {
  id: string
  status: ItemStatus
  image_url: string
  tags: string[]
}

export interface ItemPatch extends Partial<ItemInput> {
  /** undefined = tag lama dipertahankan; [] = hapus semua tag. */
  tags?: string[]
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
export function parseNewItem(body: Record<string, unknown>): NewItem {
  const allowed = ['name', 'category', 'description', 'found_location', 'floor', 'found_at', 'tags']
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) throw new HttpError(400, `Field ${key} tidak didukung. Gunakan nama field sesuai API Contract.`)
  }
  field(body, 'floor', 2)
  const tags = body.tags === undefined ? [] : parseTags(body.tags)
  return { ...parseItem(body), tags }
}

/** `tags` = satu field teks berisi JSON array nama tag. Trim, huruf kecil, tanpa duplikat. */
export function parseTags(raw: unknown): string[] {
  const bad = () => new HttpError(400,
    `Field tags harus berupa JSON array teks (maksimal ${MAX_TAGS} tag, ${MAX_TAG_LENGTH} karakter per tag).`)
  if (typeof raw !== 'string' || raw.length > 4096) throw bad()
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { throw bad() }
  if (!Array.isArray(parsed)) throw bad()
  const tags: string[] = []
  for (const entry of parsed) {
    if (typeof entry !== 'string' || entry.includes('\0')) throw bad()
    const tag = entry.trim().toLowerCase()
    if (!tag || tag.length > MAX_TAG_LENGTH) throw bad()
    if (!tags.includes(tag)) tags.push(tag)
  }
  if (tags.length > MAX_TAGS) throw bad()
  return tags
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

// PATCH tidak mengisi default untuk field yang tidak dikirim. Status tidak boleh diubah lewat PATCH.
export function parseItemPatch(body: Record<string, unknown> = {}, hasPhoto = false): ItemPatch {
  const patch: ItemPatch = {}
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
      case 'tags': patch.tags = parseTags(body.tags); break
      case 'status':
        throw new HttpError(400, 'Status tidak dapat diubah lewat PATCH. Gunakan /verify, /claim, atau DELETE.')
      default: throw new HttpError(400, `Field ${key} tidak didukung untuk edit.`)
    }
  }
  if (!hasPhoto && Object.keys(patch).length === 0) {
    throw new HttpError(400, 'Kirim minimal satu field yang akan diubah atau foto baru.')
  }
  return patch
}

function jsonObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Kirim body JSON berupa objek.')
  }
  return body as Record<string, unknown>
}

function onlyKeys(body: Record<string, unknown>, allowed: string[]) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) throw new HttpError(400, `Field ${key} tidak didukung.`)
  }
}

export interface VerifyInput {
  action: 'APPROVE' | 'REJECT'
  note: string | null
}

export function parseVerify(raw: unknown): VerifyInput {
  const body = jsonObject(raw)
  onlyKeys(body, ['action', 'note'])
  if (body.action !== 'APPROVE' && body.action !== 'REJECT') {
    throw new HttpError(400, 'action harus APPROVE atau REJECT.')
  }
  let note: string | null = null
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== 'string' || body.note.includes('\0') || body.note.trim().length > 1000) {
      throw new HttpError(400, 'note harus berupa teks maksimal 1000 karakter.')
    }
    note = body.note.trim() || null
  }
  return { action: body.action, note }
}

export interface ClaimInput {
  claimant_name: string
  claimant_contact: string
  proof_description: string
}

export function parseClaim(raw: unknown): ClaimInput {
  const body = jsonObject(raw)
  onlyKeys(body, ['claimant_name', 'claimant_contact', 'proof_description'])
  return {
    claimant_name: field(body, 'claimant_name', 120),
    claimant_contact: field(body, 'claimant_contact', 120),
    proof_description: field(body, 'proof_description', 1000)
  }
}