import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCatalogQuery, getCatalogPage } from '../dist/catalog.js'

const bad = query => assert.throws(() => parseCatalogQuery(query), { status: 400 })

test('catalog: filter opsional dan pagination default', () => {
  const query = parseCatalogQuery({ keyword: ' ', category: '', unknown: 'ignored' })
  assert.equal(query.page, 1)
  assert.equal(query.limit, 12)
  assert.equal(query.keyword, undefined)
  assert.equal(query.category, undefined)
})

test('catalog: keyword, category, location, floor, date, status dan pagination', () => {
  assert.deepEqual(parseCatalogQuery({ keyword: ' TUM_% ', category: ' Botol minum ', floor: '11', location: ' Koridor ', date_from: '2026-12-01', date_to: '2026-12-06', status: 'AVAILABLE', page: '2', limit: '5' }), {
    keyword: 'TUM_%', category: 'Botol minum', floor: 11, location: 'Koridor', date_from: '2026-12-01', date_to: '2026-12-06', status: 'AVAILABLE', page: 2, limit: 5
  })
  assert.equal(parseCatalogQuery({ status: 'RETURNED', date_from: '2024-02-29' }).date_from, '2024-02-29')
})

test('catalog: menolak parameter invalid dan duplikat', () => {
  for (const query of [
    { floor: '0' }, { floor: '12' }, { floor: '1.2' }, { page: '0' }, { page: '1e2' }, { page: '9007199254740992' }, { page: '9007199254740991', limit: '100' }, { limit: '101' }, { limit: '' }, { limit: '-1' },
    { date_from: '2026-02-29' }, { date_from: '0000-01-01' }, { date_to: '2026-12-32' }, { date_from: '2026-12-06', date_to: '2026-12-01' },
    { status: 'ARCHIVED' }, { status: 'CLAIM_PENDING' }, { keyword: ['a', 'b'] }, { category: ['x', 'x'] }, { page: ['1', '2'] }, { floor: { x: '1' } },
    { keyword: 'a'.repeat(121) }, { location: 'a'.repeat(161) }, { category: 'a'.repeat(81) }, { keyword: '\0' }
  ]) bad(query)
})

test('catalog: total pagination berasal dari store, termasuk description', async () => {
  const item = { id: 'dummy', description: 'Ciri barang' }
  const store = { async listItems(query) { assert.equal(query.page, 2); assert.equal(query.limit, 5); return { items: [item], total: 6 } } }
  assert.deepEqual(await getCatalogPage(store, { page: '2', limit: '5' }), { data: [item], pagination: { page: 2, limit: 5, total: 6, total_pages: 2 } })
})

test('catalog: halaman di luar hasil dan hasil kosong', async () => {
  const store = { async listItems() { return { items: [], total: 6 } } }
  assert.deepEqual(await getCatalogPage(store, { page: '3', limit: '5' }), { data: [], pagination: { page: 3, limit: 5, total: 6, total_pages: 2 } })
  assert.deepEqual(await getCatalogPage({ async listItems() { return { items: [], total: 0 } } }, {}), { data: [], pagination: { page: 1, limit: 12, total: 0, total_pages: 0 } })
})
