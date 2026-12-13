import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { randomUUID, scryptSync } from 'node:crypto'
import { createApp } from '../dist/app.js'
import { openStore } from '../dist/store.js'
import { resetTestDatabase } from './helpers.mjs'

const csv = [
  'nama,kategori,deskripsi,lokasi,lantai,tanggal,tags',
  'Tumbler hitam,Botol minum,Botol minum hitam,Koridor Tower 2,7,2026-12-01,tumbler;botol minum',
  'Botol biru,botol minum,Tutup putih tumbler kecil,Ruang IF-701,7,28/11/2026,',
  'Charger Asus,Elektronik,Charger 65W,Ruang IF-402,4,2026-12-02,charger',
  'Power bank,Elektronik,Diskon 100% bukan,Area belajar,3,2026-11-30,powerbank',
  'Tumbler hitam,Botol minum,duplikat dalam file,Koridor Tower 2,7,2026-12-01,',
  'Rusak,Elektronik,lantai salah,Lobi,99,2026-12-01,',
  ',Elektronik,tanpa nama,Lobi,1,2026-12-01,'
].join('\n')

describe('Database, query, dan import FindIt', () => {
  let root, store, server, base, token
  const headers = extra => ({ Authorization: 'Bearer ' + token, ...extra })
  const get = async (path, auth = false) => {
    const res = await fetch(base + path, { headers: auth ? headers() : {} })
    return { status: res.status, body: await res.json() }
  }
  const names = body => body.data.map(i => i.name)

  before(async () => {
    await resetTestDatabase()
    root = await mkdtemp(join(tmpdir(), 'findit-db-test-'))
    process.env.DATA_DIR = join(root, 'data')
    process.env.UPLOAD_DIR = join(root, 'uploads')
    if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
    else delete process.env.DATABASE_URL
    process.env.ADMIN_USERNAME = 'admin'
    const salt = 'cd'.repeat(16)
    process.env.ADMIN_PASSWORD_HASH = salt + ':' + scryptSync('password-tes', salt, 64).toString('hex')
    process.env.TOKEN_SECRET = 'kunci-khusus-untuk-tes'.repeat(3)
    store = await openStore()
    const app = await createApp(store)
    server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + server.address().port
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'password-tes' })
    })
    token = (await login.json()).access_token
  })

  after(async () => {
    if (server) await new Promise(resolve => server.close(resolve))
    if (store) await store.close()
    if (root) await rm(root, { recursive: true, force: true })
  })

  it('import CSV: dry run tidak menyimpan, import menyimpan, ringkasan benar', async () => {
    const post = (q = '') => fetch(base + '/api/admin/import' + q, {
      method: 'POST', headers: headers({ 'Content-Type': 'text/csv' }), body: csv
    }).then(async r => ({ status: r.status, body: await r.json() }))
    const dry = await post('?dry_run=true')
    assert.equal(dry.status, 200)
    assert.equal(dry.body.inserted, 4)
    assert.equal((await get('/api/items')).body.pagination.total, 0)
    const real = await post()
    assert.equal(real.body.total, 7)
    assert.equal(real.body.inserted, 4)
    assert.deepEqual(real.body.skipped, [{ line: 6, reason: 'Duplikat dalam file.' }])
    assert.deepEqual(real.body.failed.map(f => f.line), [7, 8])
    // Import ulang: semua baris valid sudah ada, tidak ada yang ganda.
    const again = await post()
    assert.equal(again.body.inserted, 0)
    assert.equal(again.body.skipped.length, 5)
    assert.equal((await get('/api/items')).body.pagination.total, 4)
  })

  it('import memerlukan admin, header wajib, dan body CSV', async () => {
    const send = (opts) => fetch(base + '/api/admin/import', { method: 'POST', ...opts }).then(r => r.status)
    assert.equal(await send({ headers: { 'Content-Type': 'text/csv' }, body: csv }), 401)
    assert.equal(await send({ headers: headers({ 'Content-Type': 'text/csv' }), body: 'a,b\n1,2' }), 400)
    assert.equal(await send({ headers: headers({ 'Content-Type': 'application/json' }), body: '{}' }), 415)
  })

  it('katalog tanpa filter menampilkan semua barang terbaru lebih dulu; barang import tanpa foto', async () => {
    const { status, body } = await get('/api/items')
    assert.equal(status, 200)
    assert.deepEqual(names(body), ['Charger Asus', 'Tumbler hitam', 'Power bank', 'Botol biru'])
    assert.deepEqual(body.pagination, { page: 1, limit: 12, total: 4, total_pages: 1 })
    assert.equal(body.data[0].image_url, '')
    assert.equal(body.data[3].found_at, '2026-11-28') // DD/MM/YYYY dinormalisasi
    assert.equal((await get('/api/items/search')).body.pagination.total, 4) // alias identik
  })

  it('keyword: case-insensitive, partial, nama/deskripsi/tag, relevansi', async () => {
    const upper = (await get('/api/items?keyword=TUM')).body
    const lower = (await get('/api/items?keyword=tum')).body
    assert.deepEqual(upper, lower)
    // Nama cocok (Tumbler hitam) lebih dulu daripada deskripsi cocok (Botol biru).
    assert.deepEqual(names(lower), ['Tumbler hitam', 'Botol biru'])
    // Alias lewat tag: 'powerbank' hanya ada pada tag (nama barangnya 'Power bank').
    assert.deepEqual(names((await get('/api/items?keyword=powerbank')).body), ['Power bank'])
    assert.deepEqual(names((await get('/api/items?keyword=adaptor')).body), [])
    // Kategori tidak ikut dicari oleh keyword; hanya nama, deskripsi, dan tag.
    assert.deepEqual(names((await get('/api/items?keyword=botol%20minum')).body), ['Tumbler hitam'])
    assert.deepEqual(names((await get('/api/items?keyword=%20%20')).body).length, 4) // kosong = tanpa filter
  })

  it('% dan _ diperlakukan sebagai karakter biasa', async () => {
    assert.equal((await get('/api/items?keyword=%25')).body.pagination.total, 1) // "Diskon 100% bukan"
    assert.equal((await get('/api/items?keyword=_')).body.pagination.total, 0)
    assert.equal((await get("/api/items?keyword=' OR 1=1 --")).body.pagination.total, 0)
  })

  it('kategori saja, kombinasi AND, lantai, lokasi, tanggal, status', async () => {
    assert.equal((await get('/api/items?category=ELEKTRONIK')).body.pagination.total, 2)
    assert.deepEqual(names((await get('/api/items?keyword=tum&category=Botol%20minum&floor=7')).body), ['Tumbler hitam', 'Botol biru'])
    assert.equal((await get('/api/items?keyword=charger&category=Botol%20minum')).body.pagination.total, 0)
    assert.deepEqual(names((await get('/api/items?floor=4')).body), ['Charger Asus'])
    assert.deepEqual(names((await get('/api/items?location=koridor')).body), ['Tumbler hitam'])
    assert.deepEqual(names((await get('/api/items?date_from=2026-12-01&date_to=2026-12-01')).body), ['Tumbler hitam'])
    assert.equal((await get('/api/items?status=AVAILABLE')).body.pagination.total, 4)
    assert.equal((await get('/api/items?status=RETURNED')).body.pagination.total, 0)
  })

  it('pagination: total sebelum limit, halaman di luar hasil tetap 200 kosong', async () => {
    const p2 = (await get('/api/items?limit=3&page=2')).body
    assert.deepEqual(p2.pagination, { page: 2, limit: 3, total: 4, total_pages: 2 })
    assert.deepEqual(names(p2), ['Botol biru'])
    const far = await get('/api/items?limit=3&page=9')
    assert.equal(far.status, 200)
    assert.deepEqual(far.body, { data: [], pagination: { page: 9, limit: 3, total: 4, total_pages: 2 } })
    assert.deepEqual((await get('/api/items?keyword=tidakada')).body,
      { data: [], pagination: { page: 1, limit: 12, total: 0, total_pages: 0 } })
  })

  it('sort: newest, oldest, nama A-Z/Z-A, override relevansi, dan validasi', async () => {
    const order = async q => names((await get('/api/items?' + q)).body)
    const newest = ['Charger Asus', 'Tumbler hitam', 'Power bank', 'Botol biru']
    assert.deepEqual(await order('sort=newest'), newest)
    assert.deepEqual(await order(''), newest) // default tidak berubah
    assert.deepEqual(await order('sort=oldest'), [...newest].reverse())
    assert.deepEqual(await order('sort=name_asc'), ['Botol biru', 'Charger Asus', 'Power bank', 'Tumbler hitam'])
    assert.deepEqual(await order('sort=name_desc'), ['Tumbler hitam', 'Power bank', 'Charger Asus', 'Botol biru'])
    // Dengan keyword: default = relevansi (nama cocok dulu); sort eksplisit menggantikannya.
    assert.deepEqual(await order('keyword=tum'), ['Tumbler hitam', 'Botol biru'])
    assert.deepEqual(await order('keyword=tum&sort=relevance'), ['Tumbler hitam', 'Botol biru'])
    assert.deepEqual(await order('keyword=tum&sort=name_asc'), ['Botol biru', 'Tumbler hitam'])
    assert.deepEqual(await order('sort=relevance'), newest) // tanpa keyword = newest
    // Pagination tetap konsisten dengan urutan.
    assert.deepEqual(await order('sort=name_asc&limit=2&page=2'), ['Power bank', 'Tumbler hitam'])
    assert.deepEqual(names((await get('/api/admin/items?sort=name_asc', true)).body)[0], 'Botol biru')
    assert.equal((await get('/api/items?sort=harga')).status, 400)
    assert.equal((await get('/api/items?sort=oldest&sort=newest')).status, 400)
  })

  it('query tidak valid ditolak 400; parameter tak dikenal diabaikan', async () => {
    for (const q of ['floor=12', 'floor=abc', 'limit=0', 'limit=101', 'page=0', 'date_from=2026-02-30',
      'date_from=2026-12-05&date_to=2026-12-01', 'keyword=a&keyword=b', 'status=ARCHIVED', 'status=FOO']) {
      assert.equal((await get('/api/items?' + q)).status, 400, q)
    }
    assert.equal((await get('/api/items?warna=merah')).status, 200)
  })

  it('daftar kategori unik dan terurut', async () => {
    assert.deepEqual((await get('/api/categories')).body, { data: ['Botol minum', 'Elektronik'] })
  })

  it('kategori tidak ganda walau huruf berbeda saat tambah barang', async () => {
    await store.create(randomUUID(), { name: 'Gelas', category: 'BOTOL MINUM', description: '', found_location: 'Kantin', floor: null, found_at: '2026-12-06' }, '/uploads/items/' + randomUUID() + '.webp', 'admin')
    assert.deepEqual((await get('/api/categories')).body.data, ['Botol minum', 'Elektronik'])
  })

  it('arsip: hilang dari publik, tampil di admin, idempoten, perlu login, tercatat di log', async () => {
    const target = (await get('/api/items?keyword=charger')).body.data[0]
    const del = id => fetch(base + '/api/items/' + id, { method: 'DELETE', headers: headers() })
    assert.equal((await fetch(base + '/api/items/' + target.id, { method: 'DELETE' })).status, 401)
    const first = await del(target.id)
    assert.equal(first.status, 200)
    assert.equal((await first.json()).status, 'ARCHIVED')
    assert.equal((await del(target.id)).status, 200) // idempoten
    assert.equal((await del(randomUUID())).status, 404)
    assert.equal((await get('/api/items/' + target.id)).status, 404)
    assert.equal((await get('/api/items?keyword=charger')).body.pagination.total, 0)
    assert.equal((await get('/api/admin/items?status=ARCHIVED', true)).body.pagination.total, 1)
    assert.equal((await get('/api/admin/items', true)).body.pagination.total, 5)
    assert.equal((await get('/api/admin/items')).status, 401)
    // Log: import sekali, arsip sekali (permintaan ulang tidak menambah log).
    assert.deepEqual((await store.activity(target.id)).map(l => l.action), ['ITEM_IMPORTED', 'ITEM_ARCHIVED'])
  })

  it('update: ubah field, aturan status, tolak barang arsip, catat log', async () => {
    const [item] = (await get('/api/items?keyword=power')).body.data
    const edited = await store.update(item.id, { name: 'Power bank Anker', category: 'elektronik', floor: 5 }, 'admin')
    assert.equal(edited.name, 'Power bank Anker')
    assert.equal(edited.category, 'Elektronik') // memakai kategori yang sudah ada
    assert.equal(edited.floor, 5)
    assert.equal(edited.image_url, '')
    assert.equal((await store.update(item.id, { status: 'RETURNED' }, 'admin')).status, 'RETURNED')
    assert.equal((await store.update(item.id, { status: 'AVAILABLE' }, 'admin')).status, 'AVAILABLE')
    await assert.rejects(store.update(item.id, { status: 'APPROVED_FOR_PICKUP' }, 'admin'), { status: 409 })
    assert.equal(await store.update(randomUUID(), { name: 'x' }, 'admin'), undefined)
    assert.deepEqual((await store.activity(item.id)).map(l => l.action),
      ['ITEM_IMPORTED', 'ITEM_UPDATED', 'ITEM_UPDATED', 'ITEM_UPDATED'])
    const archived = (await get('/api/admin/items?status=ARCHIVED', true)).body.data[0]
    await assert.rejects(store.update(archived.id, { name: 'x' }, 'admin'), { status: 409 })
  })

  it('transaksi: update dengan foto bentrok dibatalkan seluruhnya', async () => {
    const [a, b] = (await get('/api/items?category=Botol%20minum&limit=2')).body.data
    const urlA = '/uploads/items/' + randomUUID() + '.webp'
    const urlB = '/uploads/items/' + randomUUID() + '.webp'
    await store.update(a.id, {}, 'admin', urlA)
    await store.update(b.id, {}, 'admin', urlB)
    // image_url UNIQUE: memakai URL milik barang lain harus gagal dan membatalkan perubahan nama.
    await assert.rejects(store.update(b.id, { name: 'Nama Baru' }, 'admin', urlA))
    const after = await store.get(b.id)
    assert.equal(after.name, b.name)
    assert.equal(after.image_url, urlB)
  })

  it('transaksi: import yang gagal di tengah tidak menyimpan baris sebelumnya', async () => {
    const before = (await get('/api/admin/items', true)).body.pagination.total
    const row = (name, floor) => ({ line: 2, status: 'AVAILABLE', tags: ['uji'],
      item: { name, category: 'Uji', description: '', found_location: 'X', floor, found_at: '2026-12-01' } })
    await assert.rejects(store.importItems([row('Baris baik', 1), row('Baris buruk', 99)], 'admin')) // CHECK floor
    assert.equal((await get('/api/admin/items', true)).body.pagination.total, before)
    assert.ok(!(await get('/api/categories')).body.data.includes('Uji'))
  })
})