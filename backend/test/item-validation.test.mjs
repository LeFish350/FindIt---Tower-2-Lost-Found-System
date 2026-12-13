import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseItem, parseNewItem, parseItemPatch, parseTags, parseVerify, parseClaim } from '../dist/item.js'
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
  assert.throws(() => parseItemPatch({status: 'RETURNED'}), {status: 400}) // v2: status tidak lewat PATCH
  assert.deepEqual(parseItemPatch({tags: '["A"]'}), {tags: ['a']})
  assert.deepEqual(parseItemPatch({description: ''}), {description: ''})
  assert.deepEqual(parseItemPatch({}, true), {})
  assert.throws(() => parseItemPatch({floor: ''}), {status: 400})
  assert.throws(() => parseItemPatch({}), {status: 400})
})
test('tags: JSON array, trim, huruf kecil, deduplikasi, batas jumlah dan panjang', () => {
  assert.deepEqual(parseTags('[" Tumbler ","HITAM","tumbler"]'), ['tumbler', 'hitam'])
  assert.deepEqual(parseTags('[]'), [])
  assert.deepEqual(parseNewItem({...fields, floor: '7'}).tags, [])
  for (const bad of ['x', '{}', '[1]', '[""]', JSON.stringify(['a'.repeat(61)]), JSON.stringify(Array.from({length: 21}, (_, i) => 't' + i)), 5]) {
    assert.throws(() => parseTags(bad), {status: 400})
  }
})
test('verify dan claim: field wajib, batas panjang, field asing ditolak', () => {
  assert.deepEqual(parseVerify({action: 'APPROVE'}), {action: 'APPROVE', note: null})
  assert.equal(parseVerify({action: 'REJECT', note: ' alasan '}).note, 'alasan')
  for (const bad of [undefined, null, [], {}, {action: 'approve'}, {action: 'APPROVE', note: 'x'.repeat(1001)}, {action: 'APPROVE', status: 'X'}]) {
    assert.throws(() => parseVerify(bad), {status: 400})
  }
  const ok = {claimant_name: 'A', claimant_contact: 'B', proof_description: 'C'}
  assert.deepEqual(parseClaim(ok), ok)
  for (const bad of [{}, {...ok, claimant_name: ' '}, {...ok, claimant_name: 'x'.repeat(121)}, {...ok, claimant_contact: 'x'.repeat(121)},
    {...ok, proof_description: 'x'.repeat(1001)}, {...ok, extra: 1}, {...ok, claimant_name: 1}]) {
    assert.throws(() => parseClaim(bad), {status: 400})
  }
})