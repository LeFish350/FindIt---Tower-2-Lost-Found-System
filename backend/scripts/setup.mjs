import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'

const password = randomBytes(18).toString('base64url')
const salt = randomBytes(16).toString('hex')
const hash = scryptSync(password, salt, 64).toString('hex')
const credentials = {
  ADMIN_PASSWORD_HASH: `${salt}:${hash}`,
  TOKEN_SECRET: randomBytes(32).toString('hex')
}

async function setup() {
  const settings = [
    'PORT=3000',
    'FRONTEND_ORIGIN=http://localhost:5173',
    'ADMIN_USERNAME=admin',
    ...Object.entries(credentials).map(([key, value]) => key + '=' + value),
    '# DATABASE_URL=postgresql://user:password@localhost:5432/findit',
    ''
  ].join('\n')
  try {
    await writeFile('.env', settings, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    console.log('File .env sudah ada. Gunakan npm run setup -- --rotate untuk mengganti password.')
    return
  }
  console.log('Konfigurasi tersimpan di .env. Username: admin')
  console.log('Password:', password)
}

async function rotate() {
  const original = await readFile('.env', 'utf8')
  let settings = original
  for (const [key, value] of Object.entries(credentials)) {
    const line = new RegExp('^([ \\t]*(?:export[ \\t]+)?' + key + '[ \\t]*=[ \\t]*)[^\\r\\n]*', 'gm')
    settings = settings.replace(line, (_, prefix) => prefix + value)
  }
  const parsed = parseEnv(settings)
  if (Object.entries(credentials).some(([key, value]) => parsed[key] !== value)) {
    throw new Error('Periksa ADMIN_PASSWORD_HASH dan TOKEN_SECRET di .env. Rotasi dibatalkan.')
  }
  const temp = '.env.' + randomUUID() + '.tmp'
  try {
    await writeFile(temp, settings, { flag: 'wx', mode: 0o600 })
    await rename(temp, '.env')
  } finally {
    await rm(temp, { force: true })
  }
  console.log('Password dan kunci token diganti. Mulai ulang server. Username:', parsed.ADMIN_USERNAME)
  console.log('Password:', password)
}

if (process.argv.length === 2) await setup()
else if (process.argv.length === 3 && process.argv[2] === '--rotate') await rotate()
else throw new Error('Jalankan npm run setup atau npm run setup -- --rotate.')
