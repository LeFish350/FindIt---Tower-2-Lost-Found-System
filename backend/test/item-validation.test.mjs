import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseItem, parseNewItem, parseItemPatch } from '../dist/item.js'
import { parseImport } from '../dist/csv.js'
const fields = { name: 'Tumbler', category: 'Botol minum', found_location: 'Koridor', found_at: '2026-12-01' }
test('create wajib lantai, deskripsi opsional, nama field case-sensitive', () => {
  for (const bad of [fields, {...fields, floor: ''}, {...fields, floor: '12'}, {...fields, floor: '7', Description: 'salah'}]) {
    assert.throws(() => parseNewItem(bad), {status: 400})
  }
  assert.equal(parseNewItem({...fields, floor: '7'}).description, '')
  assert.equal(parseNewItem({...fields, floor: '7', description: 'Catatan'}).description, 'Catatan')
})
test('impor historis tetap boleh tanpa lantai dan foto', () => {
  assert.equal(parseItem(fields).floor, null)
  const result = parseImport('nama,kategori,lokasi,tanggal\nTumbler,Botol minum,Koridor,2026-12-01')
  assert.equal(result.failed.length, 0)
  assert.equal(result.rows[0].item.floor, null)
})
test('PATCH parsial: floor tidak dikirim berarti tetap, kosong ditolak, description boleh kosong', () => {
  assert.deepEqual(parseItemPatch({status: 'RETURNED'}), {status: 'RETURNED'})
  assert.deepEqual(parseItemPatch({description: ''}), {description: ''})
  assert.deepEqual(parseItemPatch({}, true), {})
  assert.throws(() => parseItemPatch({floor: ''}), {status: 400})
  assert.throws(() => parseItemPatch({}), {status: 400})
})
