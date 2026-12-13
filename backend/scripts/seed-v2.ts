// Synthetic demo seed. No deletion or overwriting of existing items.
// Run only on an explicitly selected development/demo PostgreSQL branch.
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.js'

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL wajib diisi untuk seed v2 (PostgreSQL + Prisma).')
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
type Status = 'REPORTED' | 'AVAILABLE' | 'REJECTED' | 'RETURNED' | 'ARCHIVED'
type Row = [string, string, string, number, string, Status, string[]]
const rows: Row[] = [
  ['Tumbler hitam', 'Botol minum', 'Koridor Tower 2', 7, 'Botol hitam dengan stiker kecil', 'AVAILABLE', ['tumbler', 'botol minum', 'hitam']],
  ['Botol minum biru', 'Botol minum', 'Ruang kelas IF-701', 7, 'Botol plastik biru', 'AVAILABLE', ['tumbler', 'botol minum']],
  ['Charger laptop Asus', 'Elektronik', 'Ruang kelas IF-402', 4, 'Charger 65W', 'AVAILABLE', ['charger', 'adaptor']],
  ['Power bank putih', 'Elektronik', 'Area belajar lantai 3', 3, 'Power bank 10000 mAh', 'AVAILABLE', ['powerbank', 'charger']],
  ['Earphone kabel', 'Elektronik', 'Lift lantai 5', 5, 'Earphone putih', 'REPORTED', ['headset']],
  ['Kunci motor Honda', 'Kunci', 'Parkiran Tower 2', 1, 'Gantungan kuning', 'AVAILABLE', ['kunci', 'motor']],
  ['Kartu mahasiswa', 'Dokumen', 'Lobi Tower 2', 1, 'Kartu dummy tanpa identitas asli', 'RETURNED', ['ktm', 'kartu']],
  ['Jaket hitam', 'Pakaian', 'Koridor Tower 2', 9, 'Jaket ukuran L', 'RETURNED', ['jaket', 'hitam']],
  ['Payung lipat', 'Aksesoris', 'Lobi Tower 2', 1, 'Payung hijau', 'ARCHIVED', ['payung']],
  ['Kacamata minus', 'Aksesoris', 'Ruang kelas IF-905', 9, 'Frame hitam', 'REPORTED', ['kacamata', 'hitam']],
  ['Buku catatan Kimia', 'Alat tulis', 'Area belajar lantai 8', 8, 'Buku bersampul oranye', 'REJECTED', ['buku']],
  ['Kotak pensil', 'Alat tulis', 'Ruang kelas IF-601', 6, 'Berisi pulpen dan penggaris', 'AVAILABLE', ['pensil']]
]
let inserted = 0
try {
  for (const [i, [name, category, foundLocation, floor, description, status, tags]] of rows.entries()) {
    const id = `f17d0000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
    const created = await prisma.$transaction(async tx => {
      if (await tx.item.findUnique({ where: { id }, select: { id: true } })) return false
      const foundAt = new Date(Date.UTC(2026, 11, i + 1))
      const [cat] = await tx.$queryRaw<Array<{ id: number }>>`
        INSERT INTO findit_upload.categories(name) VALUES (${category})
        ON CONFLICT ((lower(name))) DO UPDATE SET name = findit_upload.categories.name RETURNING id`
      await tx.item.create({ data: { id, name, description, categoryId: cat.id, foundLocation, floor, foundAt, status, createdBy: 'seed-v2' } })
      for (const tag of tags) {
        const saved = await tx.tag.upsert({ where: { name: tag }, create: { name: tag }, update: {} })
        await tx.itemTag.create({ data: { itemId: id, tagId: saved.id } })
      }
      const writeLog = (action: string, from: Status | null, to: Status) => tx.activityLog.create({ data: {
        actor: 'seed-v2', action, entityType: 'item', entityId: id,
        detail: { status_from: from, status_to: to, note: 'Data sintetis demo' }
      } })
      await writeLog('ITEM_CREATED', null, 'REPORTED')
      if (status === 'AVAILABLE' || status === 'RETURNED') await writeLog('ITEM_VERIFIED', 'REPORTED', 'AVAILABLE')
      if (status === 'REJECTED' || status === 'ARCHIVED') await writeLog('ITEM_REJECTED', 'REPORTED', 'REJECTED')
      if (status === 'RETURNED') {
        await tx.claim.create({ data: { itemId: id, claimantName: `Pemilik Demo ${i+1}`, claimantContact: `DEMO-${i+1}`, proofDescription: 'Contoh ciri barang sintetis', status: 'APPROVED', reviewedBy: 'seed-v2', reviewedAt: new Date() } })
        await writeLog('ITEM_RETURNED', 'AVAILABLE', 'RETURNED')
      }
      if (status === 'ARCHIVED') await writeLog('ITEM_ARCHIVED', 'REJECTED', 'ARCHIVED')
      return true
    }, { timeout: 30000 })
    if (created) inserted++
  }
  const grouped = await prisma.item.groupBy({ by: ['status'], where: { createdBy: 'seed-v2' }, _count: { _all: true } })
  console.log(`Seed v2: ${inserted} ditambahkan, ${rows.length - inserted} dilewati.`)
  console.table(grouped.map(r => ({ status: r.status, count: r._count._all })))
} finally {
  await prisma.$disconnect()
}
