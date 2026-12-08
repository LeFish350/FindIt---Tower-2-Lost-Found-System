import { HttpError, type PublicItem } from './item.js'

export interface CatalogQuery {
  keyword?: string
  category?: string
  floor?: number
  location?: string
  date_from?: string
  date_to?: string
  status?: 'AVAILABLE' | 'RETURNED'
  page: number
  limit: number
}

export interface CatalogStore {
  // Public only: exclude archived items; total is the filtered count before pagination.
  listItems(query: CatalogQuery): Promise<{ items: PublicItem[]; total: number }>
  listCategories(): Promise<string[]>
}

export interface ItemListResponse {
  data: PublicItem[]
  pagination: { page: number; limit: number; total: number; total_pages: number }
}

function invalid(key: string): never {
  throw new HttpError(400, `Parameter ${key} tidak valid.`)
}

function single(query: Record<string, unknown>, key: string): string | undefined {
  const value = query[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.includes('\0')) return invalid(key)
  return value
}

function text(query: Record<string, unknown>, key: string, max: number): string | undefined {
  const value = single(query, key)?.trim()
  if (!value) return undefined
  if (value.length > max) return invalid(key)
  return value
}

function integer(query: Record<string, unknown>, key: string, min: number, max: number): number | undefined {
  const value = single(query, key)
  if (value === undefined) return undefined
  if (!/^\d+$/.test(value)) return invalid(key)
  const result = Number(value)
  if (!Number.isSafeInteger(result) || result < min || result > max) return invalid(key)
  return result
}

function date(query: Record<string, unknown>, key: string): string | undefined {
  const value = single(query, key)
  if (value === undefined) return undefined
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return invalid(key)
  const parsed = new Date(value + 'T00:00:00Z')
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) return invalid(key)
  return value
}

export function parseCatalogQuery(query: Record<string, unknown>): CatalogQuery {
  const keyword = text(query, 'keyword', 120)
  const category = text(query, 'category', 80)
  const floor = integer(query, 'floor', 1, 11)
  const location = text(query, 'location', 160)
  const date_from = date(query, 'date_from')
  const date_to = date(query, 'date_to')
  if (date_from && date_to && date_from > date_to) return invalid('date_to')
  const status = text(query, 'status', 20)
  if (status !== undefined && status !== 'AVAILABLE' && status !== 'RETURNED') return invalid('status')
  const page = integer(query, 'page', 1, Number.MAX_SAFE_INTEGER) ?? 1
  const limit = integer(query, 'limit', 1, 100) ?? 12
  if (!Number.isSafeInteger((page - 1) * limit)) return invalid('page')
  return { keyword, category, floor, location, date_from, date_to, status, page, limit }
}

export async function getCatalogPage(store: CatalogStore, rawQuery: Record<string, unknown>): Promise<ItemListResponse> {
  const query = parseCatalogQuery(rawQuery)
  const { items, total } = await store.listItems(query)
  return { data: items, pagination: { page: query.page, limit: query.limit, total, total_pages: Math.ceil(total / query.limit) } }
}
