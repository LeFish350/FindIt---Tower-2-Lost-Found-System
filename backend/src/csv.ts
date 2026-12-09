import { HttpError, parseItem } from './item.js'
import type { ImportRow } from './store.js'

export const MAX_IMPORT_ROWS = 5000

/** Parser CSV (RFC 4180): kutip ganda, koma/baris baru di dalam kutipan, CRLF atau LF. */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const text = input.replace(/^\uFEFF/, '')
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      rows.push(row); row = []
    } else cell += ch
  }
  if (quoted) throw new HttpError(400, 'CSV tidak valid: tanda kutip tidak ditutup.')
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter(r => r.some(c => c.trim() !== ''))
}

// Nama kolom spreadsheet lama (Indonesia/Inggris) -> kolom aplikasi.
const COLUMN_ALIASES: Record<string, string> = {
  name: 'name', nama: 'name', nama_barang: 'name', barang: 'name',
  category: 'category', kategori: 'category', jenis: 'category',
  description: 'description', deskripsi: 'description', keterangan: 'description', ciri: 'description',
  found_location: 'found_location', lokasi: 'found_location', lokasi_ditemukan: 'found_location',
  floor: 'floor', lantai: 'floor',
  found_at: 'found_at', tanggal: 'found_at', tanggal_ditemukan: 'found_at', tgl: 'found_at',
  status: 'status',
  tags: 'tags', tag: 'tags', alias: 'tags'
}

/** Menerima YYYY-MM-DD atau DD/MM/YYYY (DD-MM-YYYY) dan mengembalikan YYYY-MM-DD; selain itu dikembalikan apa adanya. */
export function normalizeDate(value: string): string {
  const v = value.trim()
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(v)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v
}

export interface ParsedImport {
  rows: ImportRow[]
  failed: Array<{ line: number; error: string }>
  total: number
}

/** Memetakan kolom, memvalidasi tiap baris dengan aturan yang sama seperti tambah barang. */
export function parseImport(csv: string): ParsedImport {
  const table = parseCsv(csv)
  if (table.length < 2) throw new HttpError(400, 'CSV harus berisi baris header dan minimal satu baris data.')
  if (table.length - 1 > MAX_IMPORT_ROWS) throw new HttpError(413, `Maksimal ${MAX_IMPORT_ROWS} baris per import.`)
  const header = table[0].map(h => COLUMN_ALIASES[h.trim().toLowerCase().replace(/[\s-]+/g, '_')])
  for (const required of ['name', 'category', 'found_location', 'found_at']) {
    if (!header.includes(required)) throw new HttpError(400, `Kolom wajib tidak ditemukan: ${required}.`)
  }
  const rows: ImportRow[] = []
  const failed: ParsedImport['failed'] = []
  table.slice(1).forEach((cells, index) => {
    const line = index + 2
    const record: Record<string, string> = {}
    header.forEach((key, col) => { if (key && cells[col] !== undefined) record[key] = cells[col].trim() })
    try {
      const status = (record.status || 'AVAILABLE').toUpperCase()
      if (status !== 'AVAILABLE' && status !== 'RETURNED') {
        throw new HttpError(400, 'Status import harus AVAILABLE atau RETURNED.')
      }
      const item = parseItem({
        name: record.name ?? '', category: record.category ?? '',
        found_location: record.found_location ?? '', found_at: normalizeDate(record.found_at ?? ''),
        description: record.description ?? '', floor: record.floor ?? ''
      })
      const tags = [...new Set((record.tags ?? '').split(/[;|]/).map(t => t.trim().toLowerCase()).filter(Boolean))]
      if (tags.some(t => t.length > 60)) throw new HttpError(400, 'Tag maksimal 60 karakter.')
      rows.push({ line, item, status, tags })
    } catch (error) {
      if (!(error instanceof HttpError)) throw error
      failed.push({ line, error: error.message })
    }
  })
  return { rows, failed, total: table.length - 1 }
}