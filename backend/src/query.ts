import { HttpError, ITEM_STATUSES } from './item.js'

export const PUBLIC_STATUSES = ['AVAILABLE', 'RETURNED'] as const
export const SORT_BY = ['newest', 'oldest', 'name_asc'] as const
export type SortBy = (typeof SORT_BY)[number]
export const ALL_STATUSES = ITEM_STATUSES

export interface ListParams {
  keyword?: string
  category?: string
  floor?: number
  location?: string
  date_from?: string
  date_to?: string
  status?: string
  sortBy?: SortBy
  page: number
  limit: number
}

const known = ['keyword', 'category', 'floor', 'location', 'date_from', 'date_to', 'status', 'sortBy', 'page', 'limit']

function text(query: Record<string, unknown>, key: string, max: number): string | undefined {
  const value = query[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.includes('\0')) throw new HttpError(400, `Parameter ${key} tidak valid.`)
  const trimmed = value.trim()
  if (trimmed.length > max) throw new HttpError(400, `Parameter ${key} maksimal ${max} karakter.`)
  return trimmed || undefined // string kosong dianggap tidak ada
}

function integer(query: Record<string, unknown>, key: string, min: number, max: number): number | undefined {
  const raw = text(query, key, 10)
  if (raw === undefined) return undefined
  if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) {
    throw new HttpError(400, `Parameter ${key} harus bilangan bulat ${min}–${max}.`)
  }
  return Number(raw)
}

function date(query: Record<string, unknown>, key: string): string | undefined {
  const raw = text(query, key, 10)
  if (raw === undefined) return undefined
  const parsed = new Date(raw + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw.startsWith('0000') ||
      Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== raw) {
    throw new HttpError(400, `Parameter ${key} harus berupa tanggal YYYY-MM-DD yang valid.`)
  }
  return raw
}

/** Memvalidasi query string daftar barang sesuai API_CONTRACT bagian 5. */
export function parseListQuery(query: Record<string, unknown>, admin: boolean): ListParams {
  for (const key of known) {
    if (Array.isArray(query[key])) throw new HttpError(400, `Parameter ${key} tidak boleh dikirim lebih dari sekali.`)
  }
  const status = text(query, 'status', 30)
  const allowed: readonly string[] = admin ? ALL_STATUSES : PUBLIC_STATUSES
  if (status !== undefined && !allowed.includes(status)) {
    throw new HttpError(400, `Status harus salah satu dari: ${allowed.join(', ')}.`)
  }
  const sortBy = text(query, 'sortBy', 20)
  if (sortBy !== undefined && !(SORT_BY as readonly string[]).includes(sortBy)) {
    throw new HttpError(400, `sortBy harus salah satu dari: ${SORT_BY.join(', ')}.`)
  }
  const date_from = date(query, 'date_from')
  const date_to = date(query, 'date_to')
  if (date_from && date_to && date_from > date_to) {
    throw new HttpError(400, 'date_from tidak boleh lebih besar dari date_to.')
  }
  return {
    keyword: text(query, 'keyword', 120),
    category: text(query, 'category', 80),
    floor: integer(query, 'floor', 1, 11),
    location: text(query, 'location', 160),
    date_from,
    date_to,
    status,
    ...(sortBy ? { sortBy: sortBy as SortBy } : {}),
    page: integer(query, 'page', 1, 1_000_000) ?? 1,
    limit: integer(query, 'limit', 1, 100) ?? 12
  }
}