import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { randomUUID, scryptSync } from 'node:crypto'
import sharp from 'sharp'
import { createApp } from '../dist/app.js'
import { openStore } from '../dist/store.js'
import { resetTestDatabase } from './helpers.mjs'

describe('PATCH HTTP FindIt', () => {
  let root, store, server, base, token, image, item
  let failure = ''
  const meta = { name: 'Tumbler', category: 'Botol minum', found_location: 'Koridor', found_at: '2026-12-01', description: 'Tutup abu', floor: '7' }
  function form(fields = {}, bytes, key = 'photo') {
    const data = new FormData()
    for (const [k, v] of Object.entries(fields)) data.append(k, v)
    if (bytes) data.append(key, new Blob([bytes], { type: 'image/png' }), 'photo.png')
    return data
  }
  function patch(body, id = item.id, bearer = token) {
    return fetch(base + '/api/items/' + id, { method: 'PATCH', body, headers: bearer ? { Authorization: 'Bearer ' + bearer } : {} })
  }
  async function detail() {
    return (await fetch(base + '/api/admin/items/' + item.id, { headers: { Authorization: 'Bearer ' + token } })).json()
  }
  async function files() { return (await readdir(join(root, 'uploads', 'items'))).sort() }
  before(async () => {
    await resetTestDatabase()
    root = await mkdtemp(join(tmpdir(), 'findit-patch-test-'))
    process.env.DATA_DIR = join(root, 'data')
    process.env.UPLOAD_DIR = join(root, 'uploads')
    if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
    else delete process.env.DATABASE_URL
    process.env.ADMIN_USERNAME = 'admin'
    const salt = 'ef'.repeat(16)
    process.env.ADMIN_PASSWORD_HASH = salt + ':' + scryptSync('password-tes', salt, 64).toString('hex')
    process.env.TOKEN_SECRET = 'kunci-khusus-untuk-tes'.repeat(3)
    store = await openStore()
    const app = await createApp({ ...store, async update(...args) {
      if (failure === 'before') throw new Error('Simulasi update gagal sebelum commit')
      const result = await store.update(...args)
      if (failure === 'after') throw new Error('Simulasi koneksi terputus setelah commit')
      return result
    } })
    server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + server.address().port
    const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'password-tes' }) })
    assert.equal(login.status, 200)
    token = (await login.json()).access_token
    image = await sharp({ create: { width: 8, height: 6, channels: 3, background: '#29856b' } }).png().toBuffer()
    const upload = await fetch(base + '/api/items', { method: 'POST', body: form(meta, image), headers: { Authorization: 'Bearer ' + token } })
    assert.equal(upload.status, 201)
    item = await upload.json()
    assert.equal(item.status, 'REPORTED')
    // v2: PATCH hanya untuk REPORTED/AVAILABLE; verifikasi agar barang tampil publik (search/detail).
    const verified = await fetch(base + '/api/items/' + item.id + '/verify', {
      method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'APPROVE' })
    })
    assert.equal(verified.status, 200)
    item = await verified.json()
    assert.equal(item.status, 'AVAILABLE')
    assert.equal((await detail()).description, 'Tutup abu')
  })
  after(async () => {
    if (server) await new Promise(resolve => server.close(resolve))
    if (store) await store.close()
    if (root) await rm(root, { recursive: true, force: true })
  })

  it('menolak tanpa login dan media non-multipart', async () => {
    assert.equal((await patch(form({ name: 'X' }), item.id, '')).status, 401)
    assert.equal((await patch(form({ name: 'X' }), item.id, 'invalid')).status, 401)
    assert.equal((await patch('{}')).status, 415)
  })
  it('edit metadata parsial, pertahankan foto, dan description tampil di detail/search', async () => {
    const r = await patch(form({ name: 'Tumbler Baru', description: 'Stiker unik', floor: '8' }))
    assert.equal(r.status, 200)
    const edited = await r.json()
    assert.deepEqual(edited, { ...item, name: 'Tumbler Baru', description: 'Stiker unik', floor: 8 })
    assert.deepEqual(await detail(), edited)
    const search = await (await fetch(base + '/api/items/search?keyword=stiker')).json()
    assert.deepEqual(search.data, [edited])
    assert.equal((await fetch(base + item.image_url)).status, 200)
  })
  it('tujuh field teks sekaligus dengan foto, URL baru dan foto webp', async () => {
    // v2: status tidak boleh ikut dikirim lewat PATCH.
    assert.equal((await patch(form({ ...meta, status: 'RETURNED' }, image))).status, 400)
    const r = await patch(form({ ...meta, name: 'Edit lengkap', description: '' }, image))
    assert.equal(r.status, 200)
    const edited = await r.json()
    assert.equal(edited.status, 'AVAILABLE')
    assert.deepEqual((await (await fetch(base + '/api/items?status=AVAILABLE')).json()).data, [edited])
    assert.equal((await (await fetch(base + '/api/items?status=RETURNED')).json()).pagination.total, 0)
    assert.equal(edited.description, '')
    assert.equal(edited.floor, 7)
    assert.notEqual(edited.image_url, item.image_url)
    assert.deepEqual(await detail(), edited)
    const photo = await fetch(base + edited.image_url)
    assert.equal(photo.status, 200)
    assert.match(photo.headers.get('content-type'), /image\/webp/)
    assert.equal((await fetch(base + item.image_url)).status, 200)
  })
  it('menerima photo-only dan mempertahankan metadata', async () => {
    const before = await detail()
    const r = await patch(form({}, image))
    assert.equal(r.status, 200)
    const edited = await r.json()
    assert.notEqual(edited.image_url, before.image_url)
    assert.deepEqual(edited, { ...before, image_url: edited.image_url })
  })
  it('menolak field kosong wajib, tanggal, lantai, status arsip, field asing, duplikat, dan form kosong', async () => {
    const before = await detail()
    for (const fields of [{}, { name: '' }, { category: ' ' }, { found_at: '2026-02-29' }, { floor: '12' }, { floor: '' }, { description: 'x'.repeat(1001) }, { status: 'ARCHIVED' }, { notes: 'x' }]) {
      assert.equal((await patch(form(fields))).status, 400, JSON.stringify(fields))
    }
    const dup = form({ name: 'A' }); dup.append('name', 'B')
    assert.equal((await patch(dup)).status, 400)
    assert.deepEqual(await detail(), before)
  })
  it('menolak file invalid, terlalu besar, dan field file salah tanpa perubahan data/foto', async () => {
    const before = await detail(), oldFiles = await files()
    assert.equal((await patch(form({}, Buffer.from('rusak')))).status, 415)
    assert.equal((await patch(form({}, Buffer.alloc(5 * 1024 * 1024 + 1)))).status, 413)
    assert.equal((await patch(form({}, image, 'picture'))).status, 400)
    assert.deepEqual(await detail(), before)
    assert.deepEqual(await files(), oldFiles)
  })
  it('membersihkan foto baru jika ID tidak ada atau update gagal; memulihkan hasil commit ambigu', async () => {
    const before = await detail(), oldFiles = await files()
    assert.equal((await patch(form({}, image), randomUUID())).status, 404)
    assert.equal((await patch(form({ name: 'X' }), 'invalid')).status, 404)
    failure = 'before'
    try { assert.equal((await patch(form({ name: 'gagal' }, image))).status, 500) }
    finally { failure = '' }
    assert.deepEqual(await detail(), before)
    assert.deepEqual(await files(), oldFiles)
    failure = 'after'
    try {
      const r = await patch(form({ name: 'Commit berhasil' }, image))
      assert.equal(r.status, 200)
      assert.deepEqual(await detail(), await r.json())
      assert.notEqual((await detail()).image_url, before.image_url)
    } finally { failure = '' }
  })
  it('barang berstatus akhir (RETURNED/ARCHIVED) tidak dapat diedit dan foto baru dibersihkan', async () => {
    const oldFiles = await files()
    const auth = { Authorization: 'Bearer ' + token }
    const handed = await fetch(base + '/api/items/' + item.id + '/claim', {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ claimant_name: 'Budi Contoh', claimant_contact: '5025000000', proof_description: 'Stiker unik' })
    })
    assert.equal(handed.status, 200)
    assert.equal((await patch(form({ name: 'Tidak boleh (RETURNED)' }, image))).status, 409)
    const r = await fetch(base + '/api/items/' + item.id, { method: 'DELETE', headers: auth })
    assert.equal(r.status, 200)
    assert.equal((await patch(form({ name: 'Tidak boleh' }, image))).status, 409)
    assert.deepEqual(await files(), oldFiles)
    assert.equal((await fetch(base + '/api/items/' + item.id)).status, 404)
  })
})