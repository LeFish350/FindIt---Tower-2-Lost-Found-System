import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { scryptSync } from 'node:crypto'
import sharp from 'sharp'
import { createApp } from '../dist/app.js'
import { openStore } from '../dist/store.js'
import { resetTestDatabase } from './helpers.mjs'

describe('Upload foto FindIt', () => {
  let root, store, server, base, token, photo, saved
  let rejectWrite = false
  const meta = { name: 'Tumbler Hitam', category: 'Botol minum', found_location: 'Koridor', found_at: '2026-12-01', floor: '7' }

  function form(bytes, type = 'image/png', fields = meta, key = 'photo') {
    const body = new FormData()
    for (const [name, value] of Object.entries(fields)) body.set(name, value)
    if (bytes) body.set(key, new Blob([bytes], { type }), 'tumbler.png')
    return body
  }

  function upload(body, bearer = token) {
    return fetch(base + '/api/items', {
      method: 'POST', body, headers: bearer ? { Authorization: 'Bearer ' + bearer } : {}
    })
  }

  function login(password) {
    return fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password })
    })
  }

  before(async () => {
    await resetTestDatabase()
    root = await mkdtemp(join(tmpdir(), 'findit-test-'))
    process.env.DATA_DIR = join(root, 'data')
    process.env.UPLOAD_DIR = join(root, 'uploads')
    // Selalu gunakan database tes tersendiri.
    if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
    else delete process.env.DATABASE_URL
    process.env.ADMIN_USERNAME = 'admin'
    const salt = 'ab'.repeat(16)
    process.env.ADMIN_PASSWORD_HASH = salt + ':' + scryptSync('password-tes', salt, 64).toString('hex')
    process.env.TOKEN_SECRET = 'kunci-khusus-untuk-tes'.repeat(3)
    store = await openStore()
    const app = await createApp({
      ...store,
      create(...args) {
        if (rejectWrite) throw new Error('Simulasi kegagalan tulis')
        return store.create(...args)
      },
      get: id => store.get(id)
    })
    server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + server.address().port
    photo = await sharp({ create: { width: 8, height: 6, channels: 3, background: '#29856b' } }).png().toBuffer()
    const response = await login('password-tes')
    assert.equal(response.status, 200)
    token = (await response.json()).access_token
    assert.ok(token)
  })

  after(async () => {
    if (server) await new Promise(resolve => server.close(resolve))
    if (store) await store.close()
    if (root) await rm(root, { recursive: true, force: true })
  })

  it('memerlukan login admin dan menolak password salah', async () => {
    assert.equal((await login('salah')).status, 401)
    assert.equal((await upload(form(photo), '')).status, 401)
    assert.equal((await upload(form(photo), 'token-tidak-valid')).status, 401)
  })

  for (const [format, mime] of [['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']]) {
    it('menerima ' + format + ', menyimpan referensi, dan menampilkan foto publik', async () => {
      const input = await sharp(photo)[format]().withMetadata().toBuffer()
      const response = await upload(form(input, mime, { ...meta, floor: '7', description: 'Tutup abu-abu' }))
      assert.equal(response.status, 201)
      const item = await response.json()
      assert.equal(item.name, meta.name)
      assert.equal(item.floor, 7)
      assert.equal(item.description, 'Tutup abu-abu')
      assert.equal(item.status, 'REPORTED') // v2: laporan baru menunggu verifikasi
      assert.deepEqual(item.tags, [])
      assert.equal(response.headers.get('location'), '/api/items/' + item.id)
      assert.match(item.image_url, /^\/uploads\/items\/[a-f0-9-]{36}\.webp$/)
      assert.notEqual(item.image_url, saved?.image_url)
      assert.deepEqual(await (await fetch(base + '/api/admin/items/' + item.id, { headers: { Authorization: 'Bearer ' + token } })).json(), item)
      const asset = await fetch(base + item.image_url)
      assert.equal(asset.status, 200)
      assert.equal(asset.headers.get('content-type'), 'image/webp')
      const output = await sharp(Buffer.from(await asset.arrayBuffer())).metadata()
      assert.equal(output.width, 8)
      assert.equal(output.exif, undefined)
      saved = item
    })
  }

  it('menolak foto rusak, tipe palsu, dan format lain tanpa menyimpan file', async () => {
    const dir = join(root, 'uploads/items')
    const previous = await readdir(dir)
    for (const file of [Buffer.from('teks biasa'), photo.subarray(0, 30), await sharp(photo).gif().toBuffer()]) {
      assert.equal((await upload(form(file))).status, 415)
    }
    assert.deepEqual(await readdir(dir), previous)
  })

  it('menerapkan batas tepat 5 MiB', async () => {
    // PNG dengan padding merupakan input gambar yang tetap bisa didekode.
    const exact = Buffer.alloc(5 * 1024 * 1024)
    photo.copy(exact)
    assert.equal((await upload(form(exact))).status, 201)
    assert.equal((await upload(form(Buffer.concat([exact, Buffer.alloc(1)])))).status, 413)
  })

  it('memeriksa field photo, jumlah file, dan metadata barang', async () => {
    assert.equal((await upload(form(null))).status, 400)
    assert.equal((await upload(form(photo, 'image/png', meta, 'proof'))).status, 400)
    const multiple = form(photo)
    multiple.append('photo', new Blob([photo]), 'kedua.png')
    assert.equal((await upload(multiple)).status, 400)
    for (const invalid of [{ name: ' ' }, { found_at: '2026-02-30' }, { floor: '12' }]) {
      assert.equal((await upload(form(photo, 'image/png', { ...meta, ...invalid }))).status, 400)
    }
  })

  it('upload baru wajib lantai, description opsional dan nama field harus tepat', async () => {
    const { floor, ...withoutFloor } = meta
    const old = await readdir(join(root, 'uploads/items'))
    for (const fields of [withoutFloor, { ...meta, floor: '' }, { ...meta, floor: '0' }, { ...meta, Description: 'salah kapital' }]) {
      assert.equal((await upload(form(photo, 'image/png', fields))).status, 400)
    }
    assert.deepEqual(await readdir(join(root, 'uploads/items')), old)
    const r = await upload(form(photo))
    assert.equal(r.status, 201)
    const item = await r.json()
    assert.equal(item.description, '')
    assert.equal(item.floor, 7)
    assert.deepEqual(await (await fetch(base + '/api/admin/items/' + item.id, { headers: { Authorization: 'Bearer ' + token } })).json(), item)
  })

  it('membatasi akses file publik ke foto katalog', async () => {
    await writeFile(join(root, 'uploads', 'bukti.txt'), 'data privat')
    for (const url of ['/uploads/bukti.txt', '/uploads/.staging/test.webp', '/uploads/items/', '/.env']) {
      assert.equal((await fetch(base + url)).status, 404)
    }
  })

  it('membersihkan file ketika database menolak penulisan', async () => {
    const dir = join(root, 'uploads/items')
    const previous = await readdir(dir)
    rejectWrite = true
    try {
      assert.equal((await upload(form(photo))).status, 500)
    } finally {
      rejectWrite = false
    }
    assert.deepEqual(await readdir(dir), previous)
    assert.deepEqual(await readdir(join(root, 'uploads/.staging')), [])
  })

  it('mempertahankan data setelah koneksi database dibuka kembali', async () => {
    await store.close()
    store = await openStore()
    assert.deepEqual(await store.get(saved.id), saved)
    assert.equal((await fetch(base + saved.image_url)).status, 200)
  })
})