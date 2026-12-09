// Data awal (dummy) untuk demo dan pengujian: npm run seed
// Aman dijalankan berulang: baris yang sudah ada dilewati (deteksi duplikat).
import { openStore, type ImportRow } from '../src/store.js'

const rows: Array<[string, string, string, string, number | null, string, string[]]> = [
  ['Tumbler hitam', 'Botol minum', 'Botol minum hitam dengan stiker kecil', 'Koridor Tower 2', 7, '2026-12-01', ['tumbler', 'botol minum']],
  ['Botol minum biru', 'Botol minum', 'Botol plastik biru, tutup putih', 'Ruang kelas IF-701', 7, '2026-11-28', ['botol minum', 'tumbler']],
  ['Charger laptop Asus', 'Elektronik', 'Charger 65W, kabel hitam', 'Ruang kelas IF-402', 4, '2026-12-02', ['charger', 'adaptor']],
  ['Power bank putih', 'Elektronik', 'Power bank 10000 mAh', 'Area belajar lantai 3', 3, '2026-11-30', ['powerbank', 'charger']],
  ['Earphone kabel', 'Elektronik', 'Earphone putih dengan mikrofon', 'Lift lantai 5', 5, '2026-11-25', ['headset']],
  ['Kunci motor Honda', 'Kunci', 'Gantungan kunci kuning', 'Parkiran Tower 2', 1, '2026-12-03', ['kunci', 'motor']],
  ['Kartu mahasiswa', 'Dokumen', 'KTM atas nama tertutup stiker', 'Lobi Tower 2', 1, '2026-12-04', ['ktm', 'kartu']],
  ['Jaket hitam', 'Pakaian', 'Jaket hitam ukuran L', 'Koridor Tower 2', 9, '2026-11-20', ['jaket', 'hoodie']],
  ['Payung lipat', 'Aksesoris', 'Payung lipat hijau', 'Lobi Tower 2', 1, '2026-11-18', []],
  ['Kacamata minus', 'Aksesoris', 'Frame hitam, kotak abu-abu', 'Ruang kelas IF-905', 9, '2026-12-05', ['kacamata']],
  ['Buku catatan Kimia', 'Alat tulis', 'Buku bersampul oranye', 'Area belajar lantai 8', 8, '2026-11-29', ['buku']],
  ['Kotak pensil', 'Alat tulis', 'Berisi pulpen dan penggaris', 'Ruang kelas IF-601', 6, '2026-12-06', ['pensil']]
]

const data: ImportRow[] = rows.map(([name, category, description, found_location, floor, found_at, tags], i) => ({
  line: i + 2, status: 'AVAILABLE', tags,
  item: { name, category, description, found_location, floor, found_at }
}))

const store = await openStore()
try {
  const result = await store.importItems(data, 'seed')
  console.log(`Seed selesai: ${result.inserted} barang ditambahkan, ${result.skipped.length} dilewati.`)
} finally {
  await store.close()
}