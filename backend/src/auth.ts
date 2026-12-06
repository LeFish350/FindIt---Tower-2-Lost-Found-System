import { promisify } from 'node:util'
import { scrypt, timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'
import { SignJWT, jwtVerify } from 'jose'
import { HttpError } from './item.js'

const deriveKey = promisify(scrypt)
const issuer = 'findit-upload'
const audience = 'findit-admin'

export function createAuth() {
  const username = process.env.ADMIN_USERNAME
  const encoded = process.env.ADMIN_PASSWORD_HASH ?? ''
  const secret = process.env.TOKEN_SECRET ?? ''
  if (!username || !/^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(encoded) || secret.length < 32) {
    throw new Error('Konfigurasi admin belum lengkap. Jalankan npm run setup atau periksa .env.')
  }
  const [salt, hash] = encoded.split(':')
  const expected = Buffer.from(hash, 'hex')
  const key = new TextEncoder().encode(secret)

  const login: RequestHandler = async (req, res) => {
    const input = req.body ?? {}
    if (typeof input.username !== 'string' || typeof input.password !== 'string' ||
        input.password.length > 256) {
      throw new HttpError(400, 'Kirim username dan password.')
    }
    const actual = await deriveKey(input.password, salt, expected.length) as Buffer
    if (!timingSafeEqual(actual, expected) || input.username !== username) {
      throw new HttpError(401, 'Username atau password salah.')
    }
    const token = await new SignJWT({ role: 'admin' })
      .setProtectedHeader({ alg: 'HS256' }).setIssuer(issuer).setAudience(audience)
      .setSubject(username).setIssuedAt().setExpirationTime('1h').sign(key)
    res.set('Cache-Control', 'no-store').json({ access_token: token, token_type: 'Bearer', expires_in: 3600 })
  }

  const requireAdmin: RequestHandler = async (req, res, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '')
    if (!match) throw new HttpError(401, 'Login admin diperlukan.')
    try {
      const { payload } = await jwtVerify(match[1], key, { algorithms: ['HS256'], issuer, audience })
      if (payload.role !== 'admin' || payload.sub !== username) {
        throw new HttpError(403, 'Akses khusus admin.')
      }
      res.locals.admin = payload.sub
    } catch (error) {
      if (error instanceof HttpError) throw error
      throw new HttpError(401, 'Token tidak valid atau sudah kedaluwarsa.')
    }
    next()
  }

  return { login, requireAdmin }
}
