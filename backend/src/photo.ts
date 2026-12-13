import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import multer from 'multer'
import type { RequestHandler } from 'express'
import sharp from 'sharp'
import { HttpError } from './item.js'

const maxBytes = 5 * 1024 * 1024
// fields: 7 = name, category, found_location, floor, found_at, description, tags
function photoReceiver(required: boolean): RequestHandler {
  const receive = multer({
    storage: multer.memoryStorage(),
    // Busboy menghentikan file begitu jumlah byte menyentuh batas.
    limits: { fileSize: maxBytes + 1, files: 1, fields: 7, fieldSize: 4096, fieldNameSize: 80 }
  }).single('photo')

  return (req, res, next) => {
    if (!req.is('multipart/form-data')) {
      return next(new HttpError(415, 'Gunakan multipart/form-data untuk mengunggah atau mengedit barang.'))
    }
    receive(req, res, error => {
      if (error instanceof multer.MulterError) {
        const tooLarge = error.code === 'LIMIT_FILE_SIZE'
        return next(new HttpError(tooLarge ? 413 : 400,
          tooLarge ? 'Ukuran foto maksimal 5 MiB.' : 'Periksa field form. Kirim maksimal satu file dengan nama photo.'))
      }
      if (error) return next(new HttpError(400, 'Form upload tidak dapat dibaca.'))
      if (required && !req.file) return next(new HttpError(400, 'Pilih foto barang pada field photo.'))
      if (req.file && req.file.size > maxBytes) return next(new HttpError(413, 'Ukuran foto maksimal 5 MiB.'))
      next()
    })
  }
}

export const receivePhoto = photoReceiver(true)
export const receiveOptionalPhoto = photoReceiver(false)

async function encodePhoto(bytes: Buffer): Promise<Buffer> {
  try {
    const photo = sharp(bytes, { limitInputPixels: 40_000_000, failOn: 'warning' })
    const { format } = await photo.metadata()
    if (!format || !['jpeg', 'png', 'webp'].includes(format)) throw new Error('format')
    return await photo.rotate()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer()
  } catch {
    throw new HttpError(415, 'Pilih JPG, PNG, atau WebP yang valid, maksimal 40 megapiksel.')
  }
}

export async function openPhotoStorage(root = 'uploads') {
  const publicDir = resolve(root, 'items')
  const staging = resolve(root, '.staging')
  await Promise.all([mkdir(publicDir, { recursive: true }), mkdir(staging, { recursive: true })])
  return {
    publicDir,
    async save(input: Buffer) {
      const bytes = await encodePhoto(input)
      const filename = randomUUID() + '.webp'
      const dest = join(publicDir, filename)
      const temp = join(staging, filename)
      try {
        await writeFile(temp, bytes, { flag: 'wx', mode: 0o600 })
        await rename(temp, dest)
      } finally {
        await rm(temp, { force: true })
      }
      return { url: '/uploads/items/' + filename, remove: () => rm(dest, { force: true }) }
    }
  }
}