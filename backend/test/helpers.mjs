import pg from 'pg'

/** Mengosongkan schema aplikasi pada database tes (hanya jika TEST_DATABASE_URL diisi). */
export async function resetTestDatabase() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) return
  const pool = new pg.Pool({ connectionString: url })
  try {
    await pool.query('DROP SCHEMA IF EXISTS findit_upload CASCADE')
  } finally {
    await pool.end()
  }
}