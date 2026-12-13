import type { ClaimInput, ItemPatch, ItemStatus, NewItem, PublicItem, VerifyInput } from './item.js'
import type { ItemInput } from './item.js'
import type { ListParams } from './query.js'

/** Mengubah % _ \ pada input pengguna menjadi karakter literal untuk ILIKE ... ESCAPE '\'. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, ch => '\\' + ch)
}

export type { ItemPatch }

export interface ImportRow {
  line: number
  item: ItemInput
  status: 'AVAILABLE' | 'RETURNED'
  tags: string[]
}
export interface ImportResult {
  inserted: number
  skipped: Array<{ line: number; reason: string }>
}

export interface ListResult {
  data: PublicItem[]
  pagination: { page: number; limit: number; total: number; total_pages: number }
}

export interface DashboardSummary {
  total: number
  by_status: Record<ItemStatus, number>
  by_category: Array<{ category: string; count: number }>
  recent_logs: Array<{
    id: string
    item_id: string | null
    item_name: string | null
    action: string
    status_from: string | null
    status_to: string | null
    created_at: string
  }>
}

/**
 * Kontrak store (API Contract v2). Metode yang mengubah status mengembalikan:
 *  - PublicItem bila berhasil, undefined bila ID tidak ada (404),
 *  - melempar HttpError(409) bila status tersimpan tidak sesuai.
 */
export interface ItemStore {
  create(id: string, item: NewItem, imageUrl: string, admin: string): Promise<PublicItem>
  get(id: string): Promise<PublicItem | undefined>
  list(p: ListParams, admin?: boolean): Promise<ListResult>
  categories(): Promise<string[]>
  adminTags(): Promise<string[]>
  update(id: string, patch: ItemPatch, admin: string, imageUrl?: string): Promise<PublicItem | undefined>
  verify(id: string, input: VerifyInput, admin: string): Promise<PublicItem | undefined>
  claim(id: string, input: ClaimInput, admin: string): Promise<PublicItem | undefined>
  archive(id: string, admin: string): Promise<PublicItem | undefined>
  importItems(rows: ImportRow[], admin: string, dryRun?: boolean): Promise<ImportResult>
  dashboard(): Promise<DashboardSummary>
  activity(id: string): Promise<Array<{ action: string; actor: string }>>
  close(): Promise<void>
}

/** PostgreSQL + Prisma adalah satu-satunya penyimpanan; skema dimiliki Prisma Migrate. */
export async function openStore(): Promise<ItemStore> {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('DATABASE_URL belum diisi. Isi backend/.env lalu jalankan "npm run db:migrate".')
  }
  const { openPrismaStore } = await import('./store.prisma.js')
  return openPrismaStore(url)
}