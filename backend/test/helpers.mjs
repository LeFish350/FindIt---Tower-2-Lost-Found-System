import { readFile } from 'node:fs/promises'
import pg from 'pg'

/**
 * Mengosongkan schema aplikasi pada database tes lalu menerapkan migrasi awal
 * (hanya jika TEST_DATABASE_URL diisi; tanpa itu tes memakai PGlite).
 */
export async function resetTestDatabase() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) return
  const migration = await readFile(new URL('../prisma/migrations/0_init/migration.sql', import.meta.url), 'utf8')
  const pool = new pg.Pool({ connectionString: url })
  try {
    await pool.query('DROP SCHEMA IF EXISTS findit_upload CASCADE')
    await pool.query(migration)
  } finally {
    await pool.end()
  }
}