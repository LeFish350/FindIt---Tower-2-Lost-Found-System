import { randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import pg, { type QueryResultRow } from 'pg'
import { HttpError, type ItemInput, type PublicItem } from './item.js'
import type { ListParams } from './query.js'

type Params = Array<string | number | null>
interface Queryable {
  query<T extends QueryResultRow>(sql: string, params?: Params): Promise<{ rows: T[] }>
}
interface Connection extends Queryable {
  exec(sql: string): Promise<unknown>
  /** Menjalankan fn dalam satu transaksi: COMMIT jika sukses, ROLLBACK jika fn melempar error. */
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>
  close(): Promise<void>
}

async function connect(): Promise<Connection> {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
    pool.on('error', err => console.error('Koneksi PostgreSQL terputus:', err.message))
    return {
      query: (sql, params) => pool.query(sql, params),
      exec: sql => pool.query(sql),
      async transaction(fn) {
        const client = await pool.connect()
        try {
          await client.query('BEGIN')
          const result = await fn({ query: (sql, params) => client.query(sql, params) })
          await client.query('COMMIT')
          return result
        } catch (error) {
          await client.query('ROLLBACK').catch(() => undefined)
          throw error
        } finally {
          client.release()
        }
      },
      close: () => pool.end()
    }
  }
  const dir = resolve(process.env.DATA_DIR || 'data/postgres')
  await mkdir(dir, { recursive: true })
  const db = new PGlite(dir)
  await db.waitReady
  return {
    query: (sql, params) => db.query(sql, params),
    exec: sql => db.exec(sql),
    transaction: fn => db.transaction(tx => fn({ query: (sql, params) => tx.query(sql, params) })),
    close: () => db.close()
  }
}

/** Mengubah % _ \ pada input pengguna menjadi karakter literal untuk ILIKE ... ESCAPE '\'. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, ch => '\\' + ch)
}

// Perpindahan status yang boleh lewat PATCH (MVP). ARCHIVED hanya lewat DELETE (archive);
// CLAIM_PENDING dan APPROVED_FOR_PICKUP dikelola oleh alur klaim kelak.
export const PATCH_TRANSITIONS: Record<string, string[]> = {
  AVAILABLE: ['RETURNED'],
  RETURNED: ['AVAILABLE']
}

export interface ItemPatch extends Partial<ItemInput> {
  status?: string
}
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

const SELECT_ITEM = `
  SELECT i.id, i.name, i.description, c.name AS category, i.found_location,
         i.floor, to_char(i.found_at, 'YYYY-MM-DD') AS found_at, i.status,
         COALESCE(p.image_url, '') AS image_url
  FROM findit_upload.items i
  JOIN findit_upload.categories c ON c.id = i.category_id
  LEFT JOIN findit_upload.item_images p ON p.item_id = i.id`

const UPSERT_CATEGORY = `
  INSERT INTO findit_upload.categories (name) VALUES ($1)
  ON CONFLICT ((lower(name))) DO UPDATE SET name = findit_upload.categories.name
  RETURNING id`

async function fetchItem(q: Queryable, id: string): Promise<PublicItem | undefined> {
  const result = await q.query<PublicItem>(SELECT_ITEM + ' WHERE i.id = $1', [id])
  return result.rows[0]
}

async function writeLog(q: Queryable, actor: string, action: string, id: string, detail: object) {
  await q.query(
    `INSERT INTO findit_upload.activity_logs (actor, action, entity_type, entity_id, detail)
     VALUES ($1, $2, 'item', $3, $4::jsonb)`,
    [actor, action, id, JSON.stringify(detail)])
}

export interface ListResult {
  data: PublicItem[]
  pagination: { page: number; limit: number; total: number; total_pages: number }
}

/** Kontrak yang dipenuhi oleh kedua implementasi store (SQL/PGlite dan Prisma). */
export interface ItemStore {
  create(id: string, item: ItemInput, imageUrl: string, admin: string): Promise<PublicItem>
  get(id: string): Promise<PublicItem | undefined>
  list(p: ListParams, admin?: boolean): Promise<ListResult>
  categories(): Promise<string[]>
  update(id: string, patch: ItemPatch, admin: string, imageUrl?: string): Promise<PublicItem | undefined>
  archive(id: string, admin: string): Promise<PublicItem | undefined>
  importItems(rows: ImportRow[], admin: string, dryRun?: boolean): Promise<ImportResult>
  activity(id: string): Promise<Array<{ action: string; actor: string }>>
  close(): Promise<void>
}

async function openSqlStore(): Promise<ItemStore> {
  const db = await connect()
  try {
    const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8')
    await db.exec(schema)
  } catch (error) {
    await db.close()
    throw error
  }
  return {
    async create(id: string, item: ItemInput, imageUrl: string, admin: string): Promise<PublicItem> {
      // Satu statement memastikan kategori, barang, foto, dan log tersimpan bersama.
      const result = await db.query<{ status: string }>(`
        WITH category AS (
          INSERT INTO findit_upload.categories (name) VALUES ($1)
          ON CONFLICT ((lower(name))) DO UPDATE SET name = findit_upload.categories.name RETURNING id
        ), item AS (
          INSERT INTO findit_upload.items
            (id, name, description, category_id, found_location, floor, found_at, created_by)
          SELECT $2, $3, $4, category.id, $5, $6, $7, $8 FROM category
          RETURNING id, status
        ), photo AS (
          INSERT INTO findit_upload.item_images (item_id, image_url)
          SELECT id, $9 FROM item RETURNING item_id
        ), log AS (
          INSERT INTO findit_upload.activity_logs (actor, action, entity_type, entity_id)
          SELECT $8, 'ITEM_CREATED', 'item', id FROM item
        )
        SELECT item.status FROM item JOIN photo ON item.id = photo.item_id
      `, [item.category, id, item.name, item.description, item.found_location, item.floor, item.found_at, admin, imageUrl])
      return { ...item, id, status: result.rows[0].status, image_url: imageUrl }
    },

    get: (id: string) => fetchItem(db, id),

    /**
     * Daftar barang dengan pencarian, filter opsional, dan pagination.
     * Semua filter bersifat AND dan hanya dipakai jika dikirim. Nilai pengguna selalu di-bind ($n).
     * Publik tidak melihat ARCHIVED; admin melihat semuanya.
     */
    async list(p: ListParams, admin = false) {
      const params: Params = []
      const bind = (value: string | number) => '$' + params.push(value)
      const where: string[] = []
      if (!admin) where.push("i.status <> 'ARCHIVED'")
      if (p.status) where.push(`i.status = ${bind(p.status)}`)
      if (p.category) where.push(`lower(c.name) = lower(${bind(p.category)}::text)`)
      if (p.floor !== undefined) where.push(`i.floor = ${bind(p.floor)}`)
      if (p.location) where.push(`i.found_location ILIKE ${bind('%' + escapeLike(p.location) + '%')} ESCAPE '\\'`)
      if (p.date_from) where.push(`i.found_at >= ${bind(p.date_from)}::date`)
      if (p.date_to) where.push(`i.found_at <= ${bind(p.date_to)}::date`)

      let contains = ''
      let kw = ''
      if (p.keyword) {
        kw = escapeLike(p.keyword)
        contains = bind('%' + kw + '%')
        // Cocok pada nama, deskripsi, atau tag/alias barang.
        where.push(`(i.name ILIKE ${contains} ESCAPE '\\' OR i.description ILIKE ${contains} ESCAPE '\\'
          OR EXISTS (SELECT 1 FROM findit_upload.item_tags it JOIN findit_upload.tags t ON t.id = it.tag_id
                     WHERE it.item_id = i.id AND t.name ILIKE ${contains} ESCAPE '\\'))`)
      }
      const clause = where.length ? ' WHERE ' + where.join(' AND ') : ''
      const joins = ` FROM findit_upload.items i JOIN findit_upload.categories c ON c.id = i.category_id`
      // Query COUNT hanya memakai parameter filter; parameter urutan/limit ditambahkan sesudahnya.
      const count = await db.query<{ total: number }>(`SELECT count(*)::int AS total${joins}${clause}`, [...params])
      const total = count.rows[0].total

      // Urutan hasil. Tanpa parameter sort: keyword -> relevansi lalu terbaru; tanpa keyword -> terbaru.
      // sort=relevance hanya bermakna jika ada keyword (tanpa keyword sama dengan newest).
      const newest = 'i.found_at DESC, i.created_at DESC, i.id ASC'
      const fixed: Record<string, string> = {
        newest,
        oldest: 'i.found_at ASC, i.created_at ASC, i.id ASC',
        name_asc: 'lower(i.name) ASC, i.found_at DESC, i.id ASC',
        name_desc: 'lower(i.name) DESC, i.found_at DESC, i.id ASC'
      }
      const useRelevance = Boolean(p.keyword) && (p.sort === undefined || p.sort === 'relevance')
      let orderBy = (p.sort && fixed[p.sort]) || newest
      if (useRelevance) {
        // Parameter ranking hanya di-bind bila dipakai: parameter yang tidak direferensikan ditolak PostgreSQL.
        const exact = bind(kw)
        const prefix = bind(kw + '%')
        orderBy = `CASE WHEN i.name ILIKE ${exact} ESCAPE '\\' THEN 0
                        WHEN i.name ILIKE ${prefix} ESCAPE '\\' THEN 1
                        WHEN i.name ILIKE ${contains} ESCAPE '\\' THEN 2
                        WHEN i.description ILIKE ${contains} ESCAPE '\\' THEN 3
                        ELSE 4 END, ${newest}`
      }
      const limit = bind(p.limit)
      const offset = bind((p.page - 1) * p.limit)
      const rows = await db.query<PublicItem>(
        `${SELECT_ITEM}${clause} ORDER BY ${orderBy}
         LIMIT ${limit} OFFSET ${offset}`, params)
      return {
        data: rows.rows,
        pagination: { page: p.page, limit: p.limit, total, total_pages: Math.ceil(total / p.limit) }
      }
    },

    async categories(): Promise<string[]> {
      const result = await db.query<{ name: string }>(
        'SELECT name FROM findit_upload.categories ORDER BY lower(name), name')
      return result.rows.map(row => row.name)
    },

    /**
     * Mengubah barang dalam satu transaksi (baris dikunci, perubahan + foto + log atomik).
     * undefined = ID tidak ada. 409 = barang diarsipkan atau perpindahan status tidak diizinkan.
     */
    async update(id: string, patch: ItemPatch, admin: string, imageUrl?: string): Promise<PublicItem | undefined> {
      return db.transaction(async tx => {
        const current = await tx.query<{ status: string }>(
          'SELECT status FROM findit_upload.items WHERE id = $1 FOR UPDATE', [id])
        if (!current.rows[0]) return undefined
        const from = current.rows[0].status
        if (from === 'ARCHIVED') throw new HttpError(409, 'Barang yang diarsipkan tidak dapat diedit.')
        if (patch.status !== undefined && patch.status !== from &&
            !PATCH_TRANSITIONS[from]?.includes(patch.status)) {
          throw new HttpError(409, `Status ${from} tidak dapat diubah menjadi ${patch.status}.`)
        }
        const sets: string[] = ['updated_at = now()']
        const params: Params = []
        const bind = (value: string | number | null) => '$' + params.push(value)
        if (patch.category !== undefined) {
          const category = await tx.query<{ id: number }>(UPSERT_CATEGORY, [patch.category])
          sets.push(`category_id = ${bind(category.rows[0].id)}`)
        }
        for (const key of ['name', 'description', 'found_location', 'floor', 'found_at', 'status'] as const) {
          if (patch[key] !== undefined) sets.push(`${key} = ${bind(patch[key] as string | number | null)}`)
        }
        await tx.query(`UPDATE findit_upload.items SET ${sets.join(', ')} WHERE id = ${bind(id)}`, params)
        if (imageUrl) {
          await tx.query(
            `INSERT INTO findit_upload.item_images (item_id, image_url) VALUES ($1, $2)
             ON CONFLICT (item_id) DO UPDATE SET image_url = EXCLUDED.image_url`, [id, imageUrl])
        }
        await writeLog(tx, admin, 'ITEM_UPDATED', id,
          { fields: Object.keys(patch), photo_replaced: Boolean(imageUrl), status_from: from })
        return fetchItem(tx, id)
      })
    },

    /** Soft archive (idempoten). Tidak menghapus baris maupun foto. undefined = ID tidak ada. */
    async archive(id: string, admin: string): Promise<PublicItem | undefined> {
      return db.transaction(async tx => {
        const current = await tx.query<{ status: string }>(
          'SELECT status FROM findit_upload.items WHERE id = $1 FOR UPDATE', [id])
        if (!current.rows[0]) return undefined
        if (current.rows[0].status !== 'ARCHIVED') {
          await tx.query(
            `UPDATE findit_upload.items SET status = 'ARCHIVED', updated_at = now() WHERE id = $1`, [id])
          await writeLog(tx, admin, 'ITEM_ARCHIVED', id, { status_from: current.rows[0].status })
        }
        return fetchItem(tx, id)
      })
    },

    /**
     * Import barang (tanpa foto) dalam satu transaksi: jika satu insert gagal, seluruh import dibatalkan.
     * Duplikat (nama + tanggal + lokasi, tanpa membedakan huruf) dilewati, baik terhadap database
     * maupun terhadap baris lain dalam file yang sama. dryRun hanya menghitung tanpa menyimpan.
     */
    async importItems(rows: ImportRow[], admin: string, dryRun = false): Promise<ImportResult> {
      return db.transaction(async tx => {
        const skipped: ImportResult['skipped'] = []
        let inserted = 0
        const seen = new Set<string>()
        for (const row of rows) {
          const { item } = row
          const key = [item.name, item.found_at, item.found_location].map(v => v.toLowerCase()).join('|')
          if (seen.has(key)) {
            skipped.push({ line: row.line, reason: 'Duplikat dalam file.' })
            continue
          }
          seen.add(key)
          const dup = await tx.query(
            `SELECT 1 FROM findit_upload.items
             WHERE lower(name) = lower($1::text) AND found_at = $2::date
               AND lower(found_location) = lower($3::text) LIMIT 1`,
            [item.name, item.found_at, item.found_location])
          if (dup.rows.length) {
            skipped.push({ line: row.line, reason: 'Sudah ada di database.' })
            continue
          }
          inserted++
          if (dryRun) continue
          const id = randomUUID()
          const category = await tx.query<{ id: number }>(UPSERT_CATEGORY, [item.category])
          await tx.query(
            `INSERT INTO findit_upload.items
               (id, name, description, category_id, found_location, floor, found_at, status, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [id, item.name, item.description, category.rows[0].id, item.found_location,
             item.floor, item.found_at, row.status, admin])
          for (const tag of row.tags) {
            const t = await tx.query<{ id: number }>(
              `INSERT INTO findit_upload.tags (name) VALUES ($1)
               ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [tag])
            await tx.query(
              `INSERT INTO findit_upload.item_tags (item_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [id, t.rows[0].id])
          }
          await writeLog(tx, admin, 'ITEM_IMPORTED', id, { line: row.line })
        }
        return { inserted, skipped }
      })
    },

    /** Riwayat aktivitas satu barang (untuk fitur Data & Activity Log admin). */
    async activity(id: string): Promise<Array<{ action: string; actor: string }>> {
      const result = await db.query<{ action: string; actor: string }>(
        `SELECT action, actor FROM findit_upload.activity_logs
         WHERE entity_type = 'item' AND entity_id = $1 ORDER BY id`, [id])
      return result.rows
    },

    close: () => db.close()
  }
}

/**
 * Memilih implementasi: jika DATABASE_URL diisi (PostgreSQL/Neon) dipakai Prisma;
 * jika tidak, dipakai PGlite lokal tanpa instalasi.
 */
export async function openStore(): Promise<ItemStore> {
  if (process.env.DATABASE_URL) {
    const { openPrismaStore } = await import('./store.prisma.js')
    return openPrismaStore(process.env.DATABASE_URL)
  }
  return openSqlStore()
}