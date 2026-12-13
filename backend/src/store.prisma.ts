import { PrismaPg } from '@prisma/adapter-pg'
import { Prisma, PrismaClient } from './generated/prisma/client.js'
import { HttpError, type ItemInput, type PublicItem } from './item.js'
import type { ListParams } from './query.js'
import { escapeLike, PATCH_TRANSITIONS } from './store.js'
import type { ImportResult, ImportRow, ItemPatch, ItemStore, ListResult } from './store.js'

// Implementasi store memakai Prisma Client. SQL mentah ($queryRaw) hanya dipakai di tempat yang
// tidak dapat dinyatakan Prisma: upsert kategori tanpa membedakan huruf (indeks lower(name)),
// kunci baris FOR UPDATE, dan pencarian berperingkat (ILIKE + CASE).

type Tx = Prisma.TransactionClient
const withRelations = { category: true, image: true } as const
type ItemRow = Prisma.ItemGetPayload<{ include: typeof withRelations }>

const toItem = (r: ItemRow): PublicItem => ({
  id: r.id,
  name: r.name,
  description: r.description,
  category: r.category.name,
  found_location: r.foundLocation,
  floor: r.floor,
  found_at: r.foundAt.toISOString().slice(0, 10),
  status: r.status,
  image_url: r.image?.imageUrl ?? ''
})

const asDate = (value: string) => new Date(value + 'T00:00:00.000Z')

/** Kategori dicocokkan tanpa membedakan huruf; nama yang pertama tersimpan menjadi kanonik. */
async function upsertCategory(tx: Tx, name: string): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    INSERT INTO findit_upload.categories (name) VALUES (${name})
    ON CONFLICT ((lower(name))) DO UPDATE SET name = findit_upload.categories.name
    RETURNING id`
  return rows[0].id
}

async function fetchItem(db: Tx | PrismaClient, id: string): Promise<PublicItem | undefined> {
  const row = await db.item.findUnique({ where: { id }, include: withRelations })
  return row ? toItem(row) : undefined
}

function log(tx: Tx, actor: string, action: string, entityId: string, detail: Prisma.InputJsonValue = {}) {
  return tx.activityLog.create({ data: { actor, action, entityType: 'item', entityId, detail } })
}

export async function openPrismaStore(connectionString: string): Promise<ItemStore> {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  try {
    const found = await prisma.$queryRaw<Array<{ ok: boolean }>>`
      SELECT to_regclass('findit_upload.items') IS NOT NULL AS ok`
    if (!found[0]?.ok) {
      throw new Error('Tabel belum ada di database. Jalankan "npm run db:migrate" (prisma migrate deploy) terlebih dahulu.')
    }
  } catch (error) {
    await prisma.$disconnect()
    throw error
  }

  return {
    async create(id, item: ItemInput, imageUrl, admin) {
      return prisma.$transaction(async tx => {
        const categoryId = await upsertCategory(tx, item.category)
        await tx.item.create({
          data: {
            id, name: item.name, description: item.description, categoryId,
            foundLocation: item.found_location, floor: item.floor, foundAt: asDate(item.found_at),
            createdBy: admin, image: { create: { imageUrl } }
          }
        })
        await log(tx, admin, 'ITEM_CREATED', id)
        return (await fetchItem(tx, id))!
      })
    },

    get: id => fetchItem(prisma, id),

    /** Pencarian + filter + sort + pagination. Aturan sama dengan implementasi SQL (lihat DATABASE_DESIGN.md). */
    async list(p: ListParams, admin = false): Promise<ListResult> {
      const conds: Prisma.Sql[] = []
      if (!admin) conds.push(Prisma.sql`i.status <> 'ARCHIVED'`)
      if (p.status) conds.push(Prisma.sql`i.status = ${p.status}`)
      if (p.category) conds.push(Prisma.sql`lower(c.name) = lower(${p.category}::text)`)
      if (p.floor !== undefined) conds.push(Prisma.sql`i.floor = ${p.floor}`)
      if (p.location) conds.push(Prisma.sql`i.found_location ILIKE ${'%' + escapeLike(p.location) + '%'} ESCAPE '\\'`)
      if (p.date_from) conds.push(Prisma.sql`i.found_at >= ${p.date_from}::date`)
      if (p.date_to) conds.push(Prisma.sql`i.found_at <= ${p.date_to}::date`)
      const kw = p.keyword ? escapeLike(p.keyword) : ''
      const contains = '%' + kw + '%'
      if (p.keyword) {
        conds.push(Prisma.sql`(i.name ILIKE ${contains} ESCAPE '\\' OR i.description ILIKE ${contains} ESCAPE '\\'
          OR EXISTS (SELECT 1 FROM findit_upload.item_tags it JOIN findit_upload.tags t ON t.id = it.tag_id
                     WHERE it.item_id = i.id AND t.name ILIKE ${contains} ESCAPE '\\'))`)
      }
      const where = conds.length ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}` : Prisma.empty
      const from = Prisma.sql`FROM findit_upload.items i JOIN findit_upload.categories c ON c.id = i.category_id`

      const total = (await prisma.$queryRaw<Array<{ total: number }>>`SELECT count(*)::int AS total ${from} ${where}`)[0].total

      const newest = Prisma.sql`i.found_at DESC, i.created_at DESC, i.id ASC`
      const fixed: Record<string, Prisma.Sql> = {
        newest,
        oldest: Prisma.sql`i.found_at ASC, i.created_at ASC, i.id ASC`,
        name_asc: Prisma.sql`lower(i.name) ASC, i.found_at DESC, i.id ASC`,
        name_desc: Prisma.sql`lower(i.name) DESC, i.found_at DESC, i.id ASC`
      }
      const useRelevance = Boolean(p.keyword) && (p.sort === undefined || p.sort === 'relevance')
      const orderBy = useRelevance
        ? Prisma.sql`CASE WHEN i.name ILIKE ${kw} ESCAPE '\\' THEN 0
                          WHEN i.name ILIKE ${kw + '%'} ESCAPE '\\' THEN 1
                          WHEN i.name ILIKE ${contains} ESCAPE '\\' THEN 2
                          WHEN i.description ILIKE ${contains} ESCAPE '\\' THEN 3
                          ELSE 4 END, ${newest}`
        : (p.sort && fixed[p.sort]) || newest

      // Urutan ditentukan di SQL; data lengkapnya diambil lewat Prisma Client lalu disusun ulang.
      const ids = (await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT i.id::text AS id ${from} ${where} ORDER BY ${orderBy}
        LIMIT ${p.limit} OFFSET ${(p.page - 1) * p.limit}`).map(r => r.id)
      const rows = await prisma.item.findMany({ where: { id: { in: ids } }, include: withRelations })
      const byId = new Map(rows.map(r => [r.id, r]))
      return {
        data: ids.map(id => toItem(byId.get(id)!)),
        pagination: { page: p.page, limit: p.limit, total, total_pages: Math.ceil(total / p.limit) }
      }
    },

    async categories() {
      const rows = await prisma.$queryRaw<Array<{ name: string }>>`
        SELECT name FROM findit_upload.categories ORDER BY lower(name), name`
      return rows.map(r => r.name)
    },

    async update(id, patch: ItemPatch, admin, imageUrl) {
      return prisma.$transaction(async tx => {
        const current = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT status FROM findit_upload.items WHERE id = ${id}::uuid FOR UPDATE`
        if (!current[0]) return undefined
        const from = current[0].status
        if (from === 'ARCHIVED') throw new HttpError(409, 'Barang yang diarsipkan tidak dapat diedit.')
        if (patch.status !== undefined && patch.status !== from && !PATCH_TRANSITIONS[from]?.includes(patch.status)) {
          throw new HttpError(409, `Status ${from} tidak dapat diubah menjadi ${patch.status}.`)
        }
        const data: Prisma.ItemUncheckedUpdateInput = {}
        if (patch.category !== undefined) data.categoryId = await upsertCategory(tx, patch.category)
        if (patch.name !== undefined) data.name = patch.name
        if (patch.description !== undefined) data.description = patch.description
        if (patch.found_location !== undefined) data.foundLocation = patch.found_location
        if (patch.floor !== undefined) data.floor = patch.floor
        if (patch.found_at !== undefined) data.foundAt = asDate(patch.found_at)
        if (patch.status !== undefined) data.status = patch.status
        await tx.item.update({ where: { id }, data })
        if (imageUrl) {
          await tx.itemImage.upsert({
            where: { itemId: id }, create: { itemId: id, imageUrl }, update: { imageUrl }
          })
        }
        await log(tx, admin, 'ITEM_UPDATED', id,
          { fields: Object.keys(patch), photo_replaced: Boolean(imageUrl), status_from: from })
        return fetchItem(tx, id)
      })
    },

    async archive(id, admin) {
      return prisma.$transaction(async tx => {
        const current = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT status FROM findit_upload.items WHERE id = ${id}::uuid FOR UPDATE`
        if (!current[0]) return undefined
        if (current[0].status !== 'ARCHIVED') {
          await tx.item.update({ where: { id }, data: { status: 'ARCHIVED' } })
          await log(tx, admin, 'ITEM_ARCHIVED', id, { status_from: current[0].status })
        }
        return fetchItem(tx, id)
      })
    },

    async importItems(rows: ImportRow[], admin, dryRun = false): Promise<ImportResult> {
      return prisma.$transaction(async tx => {
        const skipped: ImportResult['skipped'] = []
        let inserted = 0
        const seen = new Set<string>()
        for (const row of rows) {
          const { item } = row
          const key = [item.name, item.found_at, item.found_location].map(v => v.toLowerCase()).join('|')
          if (seen.has(key)) {
            skipped.push({ line: row.line, reason: 'Duplikat dalam file.' })
            continue
          }
          seen.add(key)
          const dup = await tx.$queryRaw<unknown[]>`
            SELECT 1 FROM findit_upload.items
            WHERE lower(name) = lower(${item.name}::text) AND found_at = ${item.found_at}::date
              AND lower(found_location) = lower(${item.found_location}::text) LIMIT 1`
          if (dup.length) {
            skipped.push({ line: row.line, reason: 'Sudah ada di database.' })
            continue
          }
          inserted++
          if (dryRun) continue
          const id = crypto.randomUUID()
          const categoryId = await upsertCategory(tx, item.category)
          const tagIds: number[] = []
          for (const name of row.tags) {
            tagIds.push((await tx.tag.upsert({ where: { name }, create: { name }, update: {}, select: { id: true } })).id)
          }
          await tx.item.create({
            data: {
              id, name: item.name, description: item.description, categoryId,
              foundLocation: item.found_location, floor: item.floor, foundAt: asDate(item.found_at),
              status: row.status, createdBy: admin,
              tags: { create: tagIds.map(tagId => ({ tagId })) }
            }
          })
          await log(tx, admin, 'ITEM_IMPORTED', id, { line: row.line })
        }
        return { inserted, skipped }
      }, { timeout: 120_000, maxWait: 10_000 }) // import besar (hingga 5.000 baris) melebihi batas bawaan 5 detik
    },

    async activity(id) {
      return prisma.activityLog.findMany({
        where: { entityType: 'item', entityId: id }, orderBy: { id: 'asc' }, select: { action: true, actor: true }
      })
    },

    close: () => prisma.$disconnect()
  }
}