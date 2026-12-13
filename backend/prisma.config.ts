import { defineConfig } from 'prisma/config'

// Prisma 7 tidak membaca .env otomatis; muat manual (Node >= 22).
try { process.loadEnvFile('.env') } catch { /* .env opsional */ }

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Nilai cadangan hanya agar `prisma generate` tidak gagal tanpa DATABASE_URL.
  datasource: { url: process.env.DIRECT_URL || process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/findit' }
})