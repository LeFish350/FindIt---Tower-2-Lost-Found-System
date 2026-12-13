import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { randomUUID, scryptSync } from 'node:crypto'
import pg from 'pg'
import sharp from 'sharp'

const migrationsDir = new URL('../prisma/migrations/', import.meta.url)

// Dicatat sebelum tes mengubah process.env.DATABASE_URL, agar pengaman di bawah membandingkan dengan URL aslinya.
try { process.loadEnvFile(new URL('../.env', import.meta.url)) } catch { /* .env tidak wajib */ }
const appDatabaseUrl = process.env.DATABASE_URL

/**
 * URL database KHUSUS tes. Tes MENGHAPUS schema findit_upload di database ini, jadi:
 *  - TEST_DATABASE_URL wajib diisi (env atau backend/.env),
 *  - tidak boleh sama dengan DATABASE_URL,
 *  - nama database harus mengandung "test" (kecuali FINDIT_ALLOW_TEST_RESET=1).
 */
export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) {
    throw new Error('TEST_DATABASE_URL belum diisi. Buat database terpisah (mis. findit_test) lalu isi backend/.env. ' +
      'Lihat docs/TESTING_BACKEND.md.')
  }
  if (url === appDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL tidak boleh sama dengan DATABASE_URL: tes menghapus seluruh data aplikasi.')
  }
  const dbName = new URL(url).pathname.replace(/^\//, '')
  if (!/test/i.test(dbName) && process.env.FINDIT_ALLOW_TEST_RESET !== '1') {
    throw new Error(`Nama database tes "${dbName}" tidak mengandung "test". Tes menghapus data; ganti nama database ` +
      'atau set FINDIT_ALLOW_TEST_RESET=1 bila Anda yakin.')
  }
  return url
}

export function testPool() {
  return new pg.Pool({ connectionString: testDatabaseUrl() })
}

/** Menghapus schema aplikasi lalu menerapkan seluruh prisma/migrations/*\/migration.sql berurutan. */
export async function resetTestDatabase() {
  const dirs = (await readdir(migrationsDir, { withFileTypes: true }))
    .filter(d => d.isDirectory()).map(d => d.name)
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
  const pool = testPool()
  try {
    await pool.query('DROP SCHEMA IF EXISTS findit_upload CASCADE')
    for (const dir of dirs) {
      await pool.query(await readFile(new URL(dir + '/migration.sql', migrationsDir), 'utf8'))
    }
  } finally {
    await pool.end()
  }
}

/**
 * Menyalakan aplikasi nyata (dist/) di atas database tes yang bersih.
 * wrap(store) opsional: bungkus store untuk menyuntik kegagalan.
 */
export async function bootApp({ wrap, salt = 'ab'.repeat(16) } = {}) {
  const url = testDatabaseUrl()
  await resetTestDatabase()
  const root = await mkdtemp(join(tmpdir(), 'findit-test-'))
  process.env.UPLOAD_DIR = join(root, 'uploads')
  process.env.DATABASE_URL = url
  process.env.ADMIN_USERNAME = 'admin'
  process.env.ADMIN_PASSWORD_HASH = salt + ':' + scryptSync('password-tes', salt, 64).toString('hex')
  process.env.TOKEN_SECRET = 'kunci-khusus-untuk-tes'.repeat(3)
  const { createApp } = await import('../dist/app.js')
  const { openStore } = await import('../dist/store.js')
  const store = await openStore()
  const app = await createApp(wrap ? wrap(store) : store)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const login = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'password-tes' })
  })
  if (login.status !== 200) throw new Error('Login tes gagal: ' + login.status)
  const token = (await login.json()).access_token
  const auth = { Authorization: 'Bearer ' + token }

  /** call('GET', '/api/items', { auth: true, json: {...}, form: FormData, body, headers }) */
  async function call(method, path, { auth: withAuth = false, json, form, body, headers = {} } = {}) {
    const init = { method, headers: { ...(withAuth ? auth : {}), ...headers } }
    if (json !== undefined) {
      init.headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(json)
    } else if (form) init.body = form
    else if (body !== undefined) init.body = body
    const res = await fetch(base + path, init)
    const text = await res.text()
    let parsed = text
    try { parsed = JSON.parse(text) } catch { /* bukan JSON */ }
    return { status: res.status, body: parsed }
  }

  return {
    base, token, store, root, call, auth, randomUUID,
    get: (path, withAuth = false) => call('GET', path, { auth: withAuth }),
    async close() {
      await new Promise(resolve => server.close(resolve))
      await store.close()
      await rm(root, { recursive: true, force: true })
    }
  }
}

export async function makePhoto() {
  return sharp({ create: { width: 8, height: 6, channels: 3, background: '#29856b' } }).png().toBuffer()
}

export function itemForm(fields, photo) {
  const data = new FormData()
  for (const [k, v] of Object.entries(fields)) data.append(k, v)
  if (photo) data.append('photo', new Blob([photo], { type: 'image/png' }), 'photo.png')
  return data
}