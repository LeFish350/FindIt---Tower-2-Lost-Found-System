import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseListQuery } from '../dist/query.js'

const parseCatalogQuery = query => parseListQuery(query, false)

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
    { floor: '0' }, { floor: '12' }, { floor: '1.2' }, { page: '0' }, { page: '1e2' }, { page: '9007199254740992' }, { page: '9007199254740991', limit: '100' }, { limit: '101' }, { limit: '-1' },
    { date_from: '2026-02-29' }, { date_from: '0000-01-01' }, { date_to: '2026-12-32' }, { date_from: '2026-12-06', date_to: '2026-12-01' },
    { status: 'ARCHIVED' }, { status: 'CLAIM_PENDING' }, { keyword: ['a', 'b'] }, { category: ['x', 'x'] }, { page: ['1', '2'] }, { floor: { x: '1' } },
    { keyword: 'a'.repeat(121) }, { location: 'a'.repeat(161) }, { category: 'a'.repeat(81) }, { keyword: '\0' }
  ]) bad(query)
})

test('catalog: batas page aktif dan filter admin', () => {
  assert.equal(parseCatalogQuery({ page: '1000000' }).page, 1000000)
  bad({ page: '1000001' })
  assert.equal(parseCatalogQuery({ floor: '', date_from: '', limit: '' }).floor, undefined)
  assert.equal(parseCatalogQuery({ limit: '' }).limit, 12)
  assert.equal(parseListQuery({ status: 'ARCHIVED' }, true).status, 'ARCHIVED')
})

test('catalog: sortBy hanya newest/oldest/name_asc; status v2 untuk admin', () => {
  for (const sortBy of ['newest', 'oldest', 'name_asc']) assert.equal(parseCatalogQuery({ sortBy }).sortBy, sortBy)
  assert.equal(parseCatalogQuery({}).sortBy, undefined)
  for (const query of [{ sortBy: 'name_desc' }, { sortBy: 'relevance' }, { sortBy: ['newest', 'oldest'] }, { sortBy: 'x'.repeat(21) }]) bad(query)
  for (const status of ['REPORTED', 'AVAILABLE', 'REJECTED', 'RETURNED', 'ARCHIVED']) {
    assert.equal(parseListQuery({ status }, true).status, status)
  }
  assert.throws(() => parseListQuery({ status: 'CLAIM_PENDING' }, true), { status: 400 })
  assert.throws(() => parseListQuery({ status: 'REPORTED' }, false), { status: 400 })
})