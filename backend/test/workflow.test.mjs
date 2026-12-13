// Tes alur kerja API Contract v2: REPORTED -> verify -> AVAILABLE -> claim -> RETURNED -> archive.
// Berjalan di PostgreSQL nyata (TEST_DATABASE_URL) lewat Prisma; lihat docs/TESTING_BACKEND.md.
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootApp, itemForm, makePhoto, testPool } from './helpers.mjs'

describe('Workflow API Contract v2', () => {
  let t, photo, pool
  const meta = (name, extra = {}) => ({
    name, category: 'Botol minum', found_location: 'Koridor Tower 2', found_at: '2026-12-01',
    description: 'Tutup abu', floor: '7', ...extra
  })
  const create = async (name = 'Tumbler', extra = {}) => {
    const res = await t.call('POST', '/api/items', { auth: true, form: itemForm(meta(name, extra), photo) })
    assert.equal(res.status, 201, JSON.stringify(res.body))
    return res.body
  }
  const verify = (id, json, auth = true) => t.call('PATCH', `/api/items/${id}/verify`, { auth, json })
  const claimBody = { claimant_name: 'Budi Contoh', claimant_contact: '5025000000', proof_description: 'Stiker bintang di tutup' }
  const claim = (id, json = claimBody, auth = true) => t.call('POST', `/api/items/${id}/claim`, { auth, json })
  const available = async (name, extra) => {
    const item = await create(name, extra)
    assert.equal((await verify(item.id, { action: 'APPROVE' })).status, 200)
    return item
  }
  const count = async (sql, params = []) => (await pool.query(sql, params)).rows[0].n
  const logs = async id => (await t.store.activity(id)).map(l => l.action)

  before(async () => {
    t = await bootApp()
    pool = testPool()
    photo = await makePhoto()
  })
  after(async () => {
    if (pool) await pool.end()
    if (t) await t.close()
  })

  it('create selalu REPORTED, tag dinormalisasi, tidak tampil publik, tampil di detail admin', async () => {
    const item = await create('Tumbler hitam', { tags: JSON.stringify([' Tumbler ', 'HITAM', 'tumbler']) })
    assert.equal(item.status, 'REPORTED')
    assert.deepEqual(item.tags, ['hitam', 'tumbler'])
    assert.equal((await t.get('/api/items/' + item.id)).status, 404)
    assert.equal((await t.get('/api/items?keyword=Tumbler')).body.pagination.total, 0)
    const admin = await t.get('/api/admin/items/' + item.id, true)
    assert.equal(admin.status, 200)
    assert.equal(admin.body.status, 'REPORTED')
    assert.deepEqual(await logs(item.id), ['ITEM_CREATED'])
    const noTags = await create('Tanpa tag')
    assert.deepEqual(noTags.tags, [])
  })

  it('validasi tags: bukan JSON, bukan array, >20, >60 karakter, bukan string -> 400', async () => {
    const send = tags => t.call('POST', '/api/items', { auth: true, form: itemForm(meta('X', { tags }), photo) })
    for (const bad of ['tumbler', '{"a":1}', JSON.stringify(Array.from({ length: 21 }, (_, i) => 't' + i)),
      JSON.stringify(['x'.repeat(61)]), JSON.stringify([1]), JSON.stringify([''])]) {
      assert.equal((await send(bad)).status, 400, bad)
    }
    assert.equal((await send(JSON.stringify(Array.from({ length: 20 }, (_, i) => 't' + i)))).status, 201)
  })

  it('verify APPROVE: REPORTED -> AVAILABLE, tampil publik, log berisi status & catatan', async () => {
    const item = await create('Dompet')
    const res = await verify(item.id, { action: 'APPROVE', note: 'Cocok dengan laporan' })
    assert.equal(res.status, 200)
    assert.equal(res.body.status, 'AVAILABLE')
    assert.equal((await t.get('/api/items/' + item.id)).status, 200)
    assert.deepEqual(await logs(item.id), ['ITEM_CREATED', 'ITEM_VERIFIED'])
    const row = (await pool.query(`SELECT detail FROM findit_upload.activity_logs WHERE action='ITEM_VERIFIED' AND entity_id=$1`, [item.id])).rows[0]
    assert.deepEqual(row.detail, { status_from: 'REPORTED', status_to: 'AVAILABLE', note: 'Cocok dengan laporan' })
  })

  it('verify REJECT: REPORTED -> REJECTED, tetap tidak tampil publik', async () => {
    const item = await create('Barang ditolak')
    assert.equal((await verify(item.id, { action: 'REJECT' })).body.status, 'REJECTED')
    assert.equal((await t.get('/api/items/' + item.id)).status, 404)
    assert.deepEqual(await logs(item.id), ['ITEM_CREATED', 'ITEM_REJECTED'])
  })

  it('verify: validasi 400, tidak ada 404, ulang 409 tanpa log tambahan, 401 tanpa token', async () => {
    const item = await create('Verifikasi ulang')
    assert.equal((await verify(item.id, { action: 'MAYBE' })).status, 400)
    assert.equal((await verify(item.id, {})).status, 400)
    assert.equal((await verify(item.id, { action: 'APPROVE', note: 'x'.repeat(1001) })).status, 400)
    assert.equal((await verify(item.id, { action: 'APPROVE', status: 'RETURNED' })).status, 400)
    assert.equal((await t.call('PATCH', `/api/items/${item.id}/verify`, { auth: true, body: 'bukan json', headers: { 'Content-Type': 'text/plain' } })).status, 400)
    assert.equal((await verify(t.randomUUID(), { action: 'APPROVE' })).status, 404)
    assert.equal((await verify('bukan-uuid', { action: 'APPROVE' })).status, 404)
    assert.equal((await verify(item.id, { action: 'APPROVE' }, false)).status, 401)
    assert.equal((await verify(item.id, { action: 'APPROVE' })).status, 200)
    assert.equal((await verify(item.id, { action: 'APPROVE' })).status, 409)
    assert.equal((await verify(item.id, { action: 'REJECT' })).status, 409)
    assert.deepEqual(await logs(item.id), ['ITEM_CREATED', 'ITEM_VERIFIED'])
  })

  it('PATCH: status ditolak 400, REPORTED/AVAILABLE boleh, tag dipertahankan/diganti/dihapus', async () => {
    const item = await create('Edit tag', { tags: JSON.stringify(['a', 'b']) })
    const patch = (json, id = item.id) => {
      const form = new FormData()
      for (const [k, v] of Object.entries(json)) form.append(k, v)
      return t.call('PATCH', '/api/items/' + id, { auth: true, form })
    }
    assert.equal((await patch({ status: 'AVAILABLE' })).status, 400)
    assert.equal((await patch({ name: 'Edit tag 2' })).body.tags.join(), 'a,b') // tags tidak dikirim = tetap
    assert.equal((await patch({ tags: JSON.stringify(['c']) })).body.tags.join(), 'c')
    assert.equal((await patch({ tags: 'rusak' })).status, 400)
    assert.deepEqual((await patch({ tags: '[]' })).body.tags, [])
    await verify(item.id, { action: 'APPROVE' })
    assert.equal((await patch({ name: 'Setelah verifikasi' })).status, 200)
    assert.deepEqual((await t.get('/api/admin/tags', true)).body.data.filter(x => 'abc'.includes(x)), ['a', 'b', 'c'])
    await claim(item.id)
    assert.equal((await patch({ name: 'Sudah diserahkan' })).status, 409)
    const rejected = await create('Ditolak lalu edit')
    await verify(rejected.id, { action: 'REJECT' })
    assert.equal((await patch({ name: 'x' }, rejected.id)).status, 409)
  })

  it('claim: AVAILABLE -> RETURNED, satu klaim APPROVED, log, tanpa data pribadi di response', async () => {
    const item = await available('Kunci motor')
    const res = await claim(item.id)
    assert.equal(res.status, 200)
    assert.equal(res.body.status, 'RETURNED')
    assert.ok(!JSON.stringify(res.body).includes('Budi'))
    assert.ok(!JSON.stringify((await t.get('/api/items/' + item.id)).body).includes('Budi'))
    const rows = (await pool.query('SELECT * FROM findit_upload.claims WHERE item_id=$1', [item.id])).rows
    assert.equal(rows.length, 1)
    assert.equal(rows[0].status, 'APPROVED')
    assert.equal(rows[0].reviewed_by, 'admin')
    assert.ok(rows[0].reviewed_at)
    assert.deepEqual(await logs(item.id), ['ITEM_CREATED', 'ITEM_VERIFIED', 'ITEM_RETURNED'])
    const log = (await pool.query(`SELECT detail FROM findit_upload.activity_logs WHERE action='ITEM_RETURNED' AND entity_id=$1`, [item.id])).rows[0]
    assert.ok(!JSON.stringify(log.detail).includes('Budi'))
  })

  it('claim: validasi 400, 404, 409 dari status salah/ulang tanpa record atau log tambahan', async () => {
    const reported = await create('Belum diverifikasi')
    assert.equal((await claim(reported.id)).status, 409)
    const item = await available('Payung')
    for (const bad of [{}, { ...claimBody, claimant_name: ' ' }, { ...claimBody, claimant_name: 'x'.repeat(121) },
      { ...claimBody, claimant_contact: 'x'.repeat(121) }, { ...claimBody, proof_description: 'x'.repeat(1001) },
      { ...claimBody, proof_description: 1 }, { ...claimBody, extra: 'x' }]) {
      assert.equal((await claim(item.id, bad)).status, 400, JSON.stringify(bad).slice(0, 60))
    }
    assert.equal((await claim(t.randomUUID())).status, 404)
    assert.equal((await claim(item.id, claimBody, false)).status, 401)
    assert.equal((await claim(item.id)).status, 200)
    assert.equal((await claim(item.id)).status, 409)
    assert.equal(await count('SELECT count(*)::int AS n FROM findit_upload.claims WHERE item_id=$1', [item.id]), 1)
    assert.equal(await count(`SELECT count(*)::int AS n FROM findit_upload.activity_logs WHERE action='ITEM_RETURNED' AND entity_id=$1`, [item.id]), 1)
    assert.equal(await count('SELECT count(*)::int AS n FROM findit_upload.claims WHERE item_id=$1', [reported.id]), 0)
  })

  it('konkurensi: 5 klaim bersamaan -> hanya satu sukses; APPROVE vs REJECT -> hanya satu sukses', async () => {
    const item = await available('Laptop')
    const results = await Promise.all(Array.from({ length: 5 }, () => claim(item.id)))
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409, 409, 409, 409])
    assert.equal(await count('SELECT count(*)::int AS n FROM findit_upload.claims WHERE item_id=$1', [item.id]), 1)
    assert.equal(await count(`SELECT count(*)::int AS n FROM findit_upload.activity_logs WHERE action='ITEM_RETURNED' AND entity_id=$1`, [item.id]), 1)
    for (let round = 0; round < 5; round++) {
      const reported = await create('Balapan ' + round)
      const [a, b] = await Promise.all([verify(reported.id, { action: 'APPROVE' }), verify(reported.id, { action: 'REJECT' })])
      assert.deepEqual([a.status, b.status].sort(), [200, 409])
      const decisions = await count(`SELECT count(*)::int AS n FROM findit_upload.activity_logs WHERE entity_id=$1 AND action IN ('ITEM_VERIFIED','ITEM_REJECTED')`, [reported.id])
      assert.equal(decisions, 1)
    }
  })

  it('rollback: kegagalan tulis log membatalkan perubahan status dan klaim', async () => {
    const original = console.error
    console.error = () => {} // 500 yang disengaja tidak perlu memenuhi output tes
    const trigger = action => pool.query(`
      CREATE OR REPLACE FUNCTION findit_upload.fail_log() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'simulasi gagal tulis log'; END $$;
      DROP TRIGGER IF EXISTS fail_log ON findit_upload.activity_logs;
      CREATE TRIGGER fail_log BEFORE INSERT ON findit_upload.activity_logs
        FOR EACH ROW WHEN (NEW.action = '${action}') EXECUTE FUNCTION findit_upload.fail_log()`)
    const status = async id => (await pool.query('SELECT status FROM findit_upload.items WHERE id=$1', [id])).rows[0].status
    try {
      // Siapkan semua barang dulu; trigger baru dipasang tepat sebelum langkah yang diuji.
      const toReturn = await available('Rollback klaim')
      const toVerify = await create('Rollback verifikasi')
      const toArchive = await available('Rollback arsip')
      await claim(toArchive.id)
      await trigger('ITEM_RETURNED')
      assert.equal((await claim(toReturn.id)).status, 500)
      assert.equal(await status(toReturn.id), 'AVAILABLE')
      assert.equal(await count('SELECT count(*)::int AS n FROM findit_upload.claims WHERE item_id=$1', [toReturn.id]), 0)

      await trigger('ITEM_VERIFIED')
      assert.equal((await verify(toVerify.id, { action: 'APPROVE' })).status, 500)
      assert.equal(await status(toVerify.id), 'REPORTED')

      await trigger('ITEM_ARCHIVED')
      assert.equal((await t.call('DELETE', '/api/items/' + toArchive.id, { auth: true })).status, 500)
      assert.equal(await status(toArchive.id), 'RETURNED')
    } finally {
      console.error = original
      await pool.query('DROP TRIGGER IF EXISTS fail_log ON findit_upload.activity_logs')
    }
    // Setelah trigger dilepas, alur normal berjalan lagi.
    const again = await available('Setelah rollback')
    assert.equal((await claim(again.id)).status, 200)
  })

  it('database menjaga satu klaim APPROVED per item dan 5 nilai status', async () => {
    const item = await available('Constraint')
    await claim(item.id)
    const insert = status => pool.query(
      `INSERT INTO findit_upload.claims (item_id, claimant_name, claimant_contact, proof_description, status)
       VALUES ($1, 'x', 'x', 'x', $2)`, [item.id, status])
    await assert.rejects(insert('APPROVED'), { code: '23505' })
    await insert('REJECTED') // klaim non-APPROVED boleh banyak
    await assert.rejects(pool.query(`UPDATE findit_upload.items SET status='CLAIM_PENDING' WHERE id=$1`, [item.id]), { code: '23514' })
  })

  it('archive: hanya RETURNED/REJECTED, idempoten tanpa log ganda, hilang dari publik', async () => {
    const del = id => t.call('DELETE', '/api/items/' + id, { auth: true })
    const reported = await create('Arsip dari REPORTED')
    assert.equal((await del(reported.id)).status, 409)
    const avail = await available('Arsip dari AVAILABLE')
    assert.equal((await del(avail.id)).status, 409)
    await claim(avail.id)
    const first = await del(avail.id)
    assert.equal(first.status, 200)
    assert.equal(first.body.status, 'ARCHIVED')
    assert.equal((await del(avail.id)).status, 200)
    assert.deepEqual(await logs(avail.id), ['ITEM_CREATED', 'ITEM_VERIFIED', 'ITEM_RETURNED', 'ITEM_ARCHIVED'])
    assert.equal((await t.get('/api/items/' + avail.id)).status, 404)
    assert.equal((await t.get('/api/admin/items/' + avail.id, true)).body.status, 'ARCHIVED')
    const rejected = await create('Arsip dari REJECTED')
    await verify(rejected.id, { action: 'REJECT' })
    assert.equal((await del(rejected.id)).body.status, 'ARCHIVED')
    assert.equal((await del(t.randomUUID())).status, 404)
    assert.equal((await t.call('DELETE', '/api/items/' + rejected.id)).status, 401)
  })

  it('publik hanya AVAILABLE/RETURNED; status internal & scope=admin tidak membuka data', async () => {
    const hidden = await create('Rahasia internal')
    const shown = await available('Terlihat publik')
    const list = (await t.get('/api/items?limit=100')).body.data
    assert.ok(list.every(i => ['AVAILABLE', 'RETURNED'].includes(i.status)))
    assert.ok(list.some(i => i.id === shown.id) && !list.some(i => i.id === hidden.id))
    for (const status of ['REPORTED', 'REJECTED', 'ARCHIVED', 'CLAIM_PENDING']) {
      assert.equal((await t.get('/api/items?status=' + status)).status, 400, status)
    }
    const scoped = (await t.get('/api/items?scope=admin&limit=100')).body.data
    assert.ok(!scoped.some(i => i.id === hidden.id))
    assert.equal((await t.get('/api/admin/items?status=REPORTED&limit=100')).status, 401)
    assert.ok((await t.get('/api/admin/items?status=REPORTED&limit=100', true)).body.data.some(i => i.id === hidden.id))
  })

  it('semua route admin 401 tanpa token', async () => {
    const id = t.randomUUID()
    const routes = [['GET', '/api/admin/items'], ['GET', '/api/admin/tags'], ['GET', '/api/admin/items/' + id],
      ['GET', '/api/admin/dashboard/summary'], ['POST', '/api/items'], ['PATCH', '/api/items/' + id],
      ['PATCH', `/api/items/${id}/verify`], ['POST', `/api/items/${id}/claim`], ['DELETE', '/api/items/' + id],
      ['POST', '/api/admin/import']]
    for (const [method, path] of routes) assert.equal((await t.call(method, path)).status, 401, method + ' ' + path)
  })

  it('sortBy: newest/oldest/name_asc, validasi, relevansi tanpa sortBy, tie-breaker stabil', async () => {
    const names = ['Zeta ransel', 'alfa ransel', 'Mega ransel']
    const dates = ['2026-10-03', '2026-10-01', '2026-10-02']
    for (const [i, name] of names.entries()) {
      await available(name, { found_at: dates[i], category: 'Tas', description: 'ransel sortir' })
    }
    const order = async q => (await t.get('/api/items?category=Tas&' + q)).body.data.map(i => i.name)
    assert.deepEqual(await order('sortBy=newest'), ['Zeta ransel', 'Mega ransel', 'alfa ransel'])
    assert.deepEqual(await order('sortBy=oldest'), ['alfa ransel', 'Mega ransel', 'Zeta ransel'])
    assert.deepEqual(await order('sortBy=name_asc'), ['alfa ransel', 'Mega ransel', 'Zeta ransel'])
    assert.deepEqual(await order(''), await order('sortBy=newest'))
    assert.deepEqual(await order('sortBy=name_asc&limit=2&page=2'), ['Zeta ransel'])
    assert.deepEqual(await order('keyword=mega'), ['Mega ransel'])
    // Relevansi tanpa sortBy: nama diawali keyword mendahului yang hanya cocok di deskripsi.
    assert.deepEqual(await order('keyword=ransel&sortBy=name_asc'), ['alfa ransel', 'Mega ransel', 'Zeta ransel'])
    for (const bad of ['sortBy=harga', 'sortBy=name_desc', 'sortBy=oldest&sortBy=newest', 'sortBy=']) {
      const res = await t.get('/api/items?' + bad)
      assert.equal(res.status, bad === 'sortBy=' ? 200 : 400, bad)
    }
    // Item dengan sorting yang sama (found_at sama) tidak tertukar antar halaman.
    for (let i = 0; i < 4; i++) await available('Kembar ' + i, { found_at: '2026-09-09', category: 'Kembar' })
    const pages = []
    for (const page of [1, 2]) pages.push(...(await t.get(`/api/items?category=Kembar&limit=2&page=${page}`)).body.data.map(i => i.id))
    assert.equal(new Set(pages).size, 4)
  })

  it('tag ikut dicari oleh keyword', async () => {
    await available('Botol tag', { tags: JSON.stringify(['tumblerx']) })
    assert.deepEqual((await t.get('/api/items?keyword=tumblerx')).body.data.map(i => i.name), ['Botol tag'])
  })

  it('import historis: AVAILABLE/RETURNED + tags, dry-run tidak menyimpan, tanpa klaim palsu', async () => {
    const csv = ['nama,kategori,lokasi,tanggal,status,tags',
      'Arsip lama A,Dokumen,Lobi,2026-01-10,RETURNED,lama;dokumen',
      'Arsip lama B,Dokumen,Lobi,2026-01-11,AVAILABLE,lama'].join('\n')
    const post = q => t.call('POST', '/api/admin/import' + q, { auth: true, body: csv, headers: { 'Content-Type': 'text/csv' } })
    const claimsBefore = await count('SELECT count(*)::int AS n FROM findit_upload.claims')
    const dry = await post('?dry_run=true')
    assert.equal(dry.body.inserted, 2)
    assert.equal((await t.get('/api/items?keyword=Arsip lama')).body.pagination.total, 0)
    assert.equal((await post('')).body.inserted, 2)
    const found = (await t.get('/api/items?keyword=Arsip lama&sortBy=name_asc')).body.data
    assert.deepEqual(found.map(i => i.status), ['RETURNED', 'AVAILABLE'])
    assert.deepEqual(found[0].tags, ['dokumen', 'lama'])
    assert.equal(await count('SELECT count(*)::int AS n FROM findit_upload.claims'), claimsBefore)
    const bad = ['nama,kategori,lokasi,tanggal,status', 'X,Y,Z,2026-01-01,REPORTED'].join('\n')
    const rejected = await t.call('POST', '/api/admin/import', { auth: true, body: bad, headers: { 'Content-Type': 'text/csv' } })
    assert.equal(rejected.body.inserted, 0)
    assert.equal(rejected.body.failed.length, 1)
  })

  it('dashboard: cocok dengan seluruh data (>1 halaman), semua status, berubah setelah mutasi', async () => {
    const summary = async () => (await t.get('/api/admin/dashboard/summary', true)).body
    const before = await summary()
    const dbTotal = await count('SELECT count(*)::int AS n FROM findit_upload.items')
    assert.equal(before.total, dbTotal)
    assert.ok(before.total > 12, 'harus lebih dari satu halaman katalog')
    assert.deepEqual(Object.keys(before.by_status).sort(), ['ARCHIVED', 'AVAILABLE', 'REJECTED', 'REPORTED', 'RETURNED'])
    assert.equal(Object.values(before.by_status).reduce((a, b) => a + b, 0), before.total)
    assert.equal(before.by_category.reduce((a, c) => a + c.count, 0), before.total)
    for (const [status, n] of Object.entries(before.by_status)) {
      assert.equal(n, await count('SELECT count(*)::int AS n FROM findit_upload.items WHERE status=$1', [status]), status)
    }
    assert.ok(before.recent_logs.length <= 10 && before.recent_logs.length > 0)
    for (const log of before.recent_logs) {
      assert.equal(typeof log.id, 'string')
      assert.deepEqual(Object.keys(log).sort(), ['action', 'created_at', 'id', 'item_id', 'item_name', 'status_from', 'status_to'])
    }
    assert.ok(Number(before.recent_logs[0].id) > Number(before.recent_logs[1].id))
    assert.ok(!JSON.stringify(before).includes('Budi'))
    const item = await create('Dashboard berubah')
    const after = await summary()
    assert.equal(after.total, before.total + 1)
    assert.equal(after.by_status.REPORTED, before.by_status.REPORTED + 1)
    assert.equal(after.recent_logs[0].action, 'ITEM_CREATED')
    assert.equal(after.recent_logs[0].item_id, item.id)
    assert.equal(after.recent_logs[0].status_to, 'REPORTED')
  })
})