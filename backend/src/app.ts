import { randomUUID } from 'node:crypto'
import express, { type ErrorRequestHandler } from 'express'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { createAuth } from './auth.js'
import { HttpError, parseNewItem, parseItemPatch } from './item.js'
import { parseImport } from './csv.js'
import { parseListQuery } from './query.js'
import { openPhotoStorage, receivePhoto, receiveOptionalPhoto } from './photo.js'
import type { ItemStore } from './store.js'

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const itemId = new RegExp('^' + uuid + '$', 'i')
const photoPath = new RegExp('^/' + uuid + '\\.webp$')

export async function createApp(store: ItemStore) {
  const storage = await openPhotoStorage(process.env.UPLOAD_DIR)
  const { login, requireAdmin } = createAuth()
  const app = express()
  app.disable('x-powered-by')
  app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }))
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    next()
  })

  app.post('/api/auth/login', rateLimit({
    windowMs: 15 * 60_000, limit: 15, skipSuccessfulRequests: true,
    standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: 'Terlalu banyak percobaan login. Coba lagi nanti.' }
  }), express.json({ limit: '4kb' }), login)

  app.post('/api/items', requireAdmin, receivePhoto, async (req, res) => {
    const item = parseNewItem(req.body)
    const id = randomUUID()
    const photo = await storage.save(req.file!.buffer)
    let result
    try {
      result = await store.create(id, item, photo.url, res.locals.admin)
    } catch (error) {
      // Koneksi bisa putus sesudah COMMIT. Pastikan status sebelum menghapus foto.
      result = await store.get(id)
      if (!result) {
        await photo.remove()
        throw error
      }
    }
    res.status(201).location('/api/items/' + id).json(result)
  })

  // Daftar & Smart Search publik. Harus didaftarkan sebelum /api/items/:id.
  app.get(['/api/items', '/api/items/search'], async (req, res) => {
    res.json(await store.list(parseListQuery(req.query, false), false))
  })

  app.get('/api/categories', async (_req, res) => {
    res.json({ data: await store.categories() })
  })

  app.get('/api/admin/items', requireAdmin, async (req, res) => {
    res.json(await store.list(parseListQuery(req.query, true), true))
  })

  app.patch('/api/items/:id', requireAdmin, receiveOptionalPhoto, async (req, res) => {
    const id = String(req.params.id)
    if (!itemId.test(id)) throw new HttpError(404, 'Barang tidak ditemukan.')
    const patch = parseItemPatch(req.body, Boolean(req.file))
    const photo = req.file ? await storage.save(req.file.buffer) : undefined
    let result
    try {
      result = await store.update(id, patch, res.locals.admin, photo?.url)
    } catch (error) {
      if (photo) {
        if (error instanceof HttpError) {
          // Konflik bisnis: transaksi sudah dibatalkan.
          await photo.remove()
        } else {
          // COMMIT mungkin sudah berhasil meskipun koneksi terputus. Jangan hapus
          // foto jika hasil pemeriksaan tidak diketahui atau foto sudah direferensikan.
          const current = await store.get(id).catch(() => undefined)
          if (current?.image_url === photo.url) {
            res.json(current)
            return
          }
          // Pada kegagalan tak terduga, pertahankan foto jika status DB tidak dapat
          // dipastikan. File orphan dapat dibersihkan terpisah setelah rekonsiliasi.
          if (current) await photo.remove()
        }
      }
      throw error
    }
    if (!result) {
      if (photo) await photo.remove()
      throw new HttpError(404, 'Barang tidak ditemukan.')
    }
    // Foto lama dipertahankan: URL publik immutable mungkin masih di-cache.
    res.json(result)
  })

  app.delete('/api/items/:id', requireAdmin, async (req, res) => {
    const id = String(req.params.id)
    if (!itemId.test(id)) throw new HttpError(404, 'Barang tidak ditemukan.')
    const item = await store.archive(id, res.locals.admin)
    if (!item) throw new HttpError(404, 'Barang tidak ditemukan.')
    res.json(item)
  })

  // Import CSV (body text/csv). ?dry_run=true hanya memvalidasi dan menampilkan pratinjau hasil.
  app.post('/api/admin/import', requireAdmin, express.text({ type: ['text/csv', 'text/plain'], limit: '2mb' }),
    async (req, res) => {
      if (typeof req.body !== 'string' || !req.body.trim()) {
        throw new HttpError(415, 'Kirim isi file CSV dengan Content-Type text/csv.')
      }
      const parsed = parseImport(req.body)
      const dryRun = req.query.dry_run === 'true'
      const result = await store.importItems(parsed.rows, res.locals.admin, dryRun)
      res.json({
        dry_run: dryRun, total: parsed.total, inserted: result.inserted,
        skipped: result.skipped, failed: parsed.failed
      })
    })

  app.get('/api/items/:id', async (req, res) => {
    if (!itemId.test(req.params.id)) throw new HttpError(404, 'Barang tidak ditemukan.')
    const item = await store.get(req.params.id)
    // Barang yang diarsipkan tidak tampil di detail publik (API_CONTRACT bagian 6).
    if (!item || item.status === 'ARCHIVED') throw new HttpError(404, 'Barang tidak ditemukan.')
    res.json(item)
  })

  app.use('/uploads/items', (req, _res, next) => {
    if (!photoPath.test(req.path)) return next(new HttpError(404, 'Foto tidak ditemukan.'))
    next()
  }, express.static(storage.publicDir, { index: false, redirect: false, immutable: true, maxAge: '1d' }))

  app.use((_req, _res, next) => next(new HttpError(404, 'Halaman tidak ditemukan.')))
  const onError: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) return next(err)
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message })
    } else if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      res.status(err.status).json({ error: 'Periksa ukuran dan format JSON.' })
    } else {
      console.error(err)
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses permintaan.' })
    }
  }
  app.use(onError)
  return app
}