import { randomUUID } from 'node:crypto'
import express, { type ErrorRequestHandler } from 'express'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { createAuth } from './auth.js'
import { HttpError, parseItem } from './item.js'
import { openPhotoStorage, receivePhoto } from './photo.js'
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
    const item = parseItem(req.body)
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

  app.get('/api/items/:id', async (req, res) => {
    if (!itemId.test(req.params.id)) throw new HttpError(404, 'Barang tidak ditemukan.')
    const item = await store.get(req.params.id)
    if (!item) throw new HttpError(404, 'Barang tidak ditemukan.')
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
