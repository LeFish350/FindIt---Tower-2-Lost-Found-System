import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import pg, { type QueryResultRow } from 'pg'
import type { ItemInput, PublicItem } from './item.js'

type Params = Array<string | number | null>
interface Connection {
  query<T extends QueryResultRow>(sql: string, params?: Params): Promise<{ rows: T[] }>
  exec(sql: string): Promise<unknown>
  close(): Promise<void>
}

async function connect(): Promise<Connection> {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
    pool.on('error', err => console.error('Koneksi PostgreSQL terputus:', err.message))
    return {
      query: (sql, params) => pool.query(sql, params),
      exec: sql => pool.query(sql),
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
    close: () => db.close()
  }
}

export async function openStore() {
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
      // Satu statement memastikan kategori, barang, dan path foto tersimpan bersama.
      const result = await db.query<{ status: string }>(`
        WITH category AS (
          INSERT INTO findit_upload.categories (name) VALUES ($1)
          ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id
        ), item AS (
          INSERT INTO findit_upload.items
            (id, name, description, category_id, found_location, floor, found_at, created_by)
          SELECT $2, $3, $4, category.id, $5, $6, $7, $8 FROM category
          RETURNING id, status
        ), photo AS (
          INSERT INTO findit_upload.item_images (item_id, image_url)
          SELECT id, $9 FROM item RETURNING item_id
        )
        SELECT item.status FROM item JOIN photo ON item.id = photo.item_id
      `, [item.category, id, item.name, item.description, item.found_location, item.floor, item.found_at, admin, imageUrl])
      return { ...item, id, status: result.rows[0].status, image_url: imageUrl }
    },
    async get(id: string): Promise<PublicItem | undefined> {
      const result = await db.query<PublicItem>(`
        SELECT i.id, i.name, i.description, c.name AS category, i.found_location,
               i.floor, to_char(i.found_at, 'YYYY-MM-DD') AS found_at, i.status, p.image_url
        FROM findit_upload.items i
        JOIN findit_upload.categories c ON c.id = i.category_id
        JOIN findit_upload.item_images p ON p.item_id = i.id
        WHERE i.id = $1
      `, [id])
      return result.rows[0]
    },
    close: () => db.close()
  }
}

export type ItemStore = Awaited<ReturnType<typeof openStore>>
