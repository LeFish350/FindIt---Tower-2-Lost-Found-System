# FindIt — Tower 2 ITS Lost & Found System

> Lost Something? Find It Here.

Final project Pemrograman Web. FindIt membantu mahasiswa mencari barang temuan di Tower 2 ITS dan petugas mengelola laporan, verifikasi, serah-terima, serta arsip barang dalam satu sistem.

## Fitur v2

- Katalog dan detail publik tanpa login, pencarian nama/deskripsi/tag, filter, sorting, pagination, dan URL query yang tersinkronisasi.
- Login admin dengan JWT, dashboard statistik seluruh data, pengelolaan laporan, verifikasi, klaim oleh petugas, dan arsip.
- PostgreSQL (Neon) melalui Prisma ORM, relasi many-to-many tag, transaksi status dan audit trail.
- Upload foto menggunakan Multer dan Sharp dengan hasil WebP; frontend React, TypeScript, Vite, React Router dan Tailwind CSS v3.

## Kelompok 11 - Pemrograman Web A

| Anggota | Kontribusi |
|---|---|
| Mahrinza (074) | Tech Lead & Backend Lead: arsitektur, kontrak API, fondasi Prisma/Neon, integrasi, code review dan pengujian |
| Rifki (087) | Backend & database: implementasi API v2, transaksi workflow, pencarian, filter, pengujian backend |
| Nazwa (018) | Frontend publik: beranda, katalog, pencarian, filter, service layer, Tailwind dan integrasi |
| Senna (106) | Frontend admin/detail: login, dashboard, form, verifikasi, klaim, arsip, UI dan dokumentasi |

## Link Powerpoint :
[PPT FINAL PROJECT PEMWEB A - K11](https://canva.link/659f2tz7r4ilayg)

## Struktur repository

```text
FindIt/
  backend/       Express, TypeScript, Prisma, migrasi, seed, test
  frontend/      React, Vite, routing, komponen dan service API
  docs/          Arsitektur, kontrak API, pengujian dan wireframe
  README.md
```

## Quick start (Windows PowerShell)

Gunakan Node.js 22.12+ yang memenuhi persyaratan dependensi; integrasi diuji dengan Node.js 24.16.0. Siapkan PostgreSQL/Neon development tersendiri. Backend v2 **wajib PostgreSQL**; PGlite tidak lagi menjadi fallback.

### Terminal 1 — backend

Dari root repository:

```powershell
cd backend
npm ci
npm run setup
```

Pada setup pertama simpan password admin yang tercetak secara privat. Jika `.env` sudah ada, setup tidak menimpa konfigurasi. Edit `backend/.env` secara lokal: isi `DATABASE_URL` dan `DIRECT_URL` dengan connection string PostgreSQL dari **branch dan database development yang sama** (lihat [Backend README](backend/README.md)). Gunakan direct URL untuk migrasi; runtime dapat memakai pooled URL. Jangan memasukkan kredensial asli ke Git.

```powershell
npm run db:migrate
npm run build
npm start
```

Untuk database development baru yang telah diverifikasi targetnya, `npm run seed:v2` dapat dijalankan setelah migrasi untuk menambahkan 12 data sintetis. Tidak perlu seed ulang database demo yang sudah terisi. Seed tidak menyediakan semua foto katalog.

### Terminal 2 — frontend

Dari root repository, pada terminal baru:

```powershell
cd frontend
npm ci
$env:VITE_API_URL = "http://localhost:3000"
$env:VITE_USE_MOCK = "false"
npm run dev -- --port 5173 --strictPort
```

Buka http://localhost:5173. Admin login di http://localhost:5173/admin/login menggunakan kredensial lokal hasil setup.

### Workflow barang

```mermaid
flowchart LR
    R[REPORTED] -->|APPROVE| A[AVAILABLE]
    R -->|REJECT| J[REJECTED]
    A -->|Claim| T[RETURNED]
    T -->|Archive| X[ARCHIVED]
    J -->|Archive| X
```

Hanya `AVAILABLE` dan `RETURNED` terlihat di katalog/detail publik. Klaim merupakan pencatatan serah-terima oleh petugas, bukan pengajuan mandiri dari mahasiswa.

## Dokumentasi dan pengujian

- [System Architecture v2](docs/SYSTEM_ARCHITECTURE.md)
- [API Contract v2 — kontrak aktif](docs/API_CONTRACT_V2.md)
- [Backend setup](backend/README.md) dan [Frontend setup](frontend/README.md)
- [Pengujian backend dan integrasi](docs/TESTING_BACKEND.md)
- [Bukti Skenario 1 — End-to-End Flow](docs/testing/01_E2E/)
- [Bukti Skenario 2 — Positive & Negative Cases](docs/testing/02_Positive_Negative/)
- [Bukti Skenario 3 — Dashboard & Pagination](docs/testing/03_Dashboard_Pagination/)
- [Screenshot tambahan aplikasi](docs/testing/Tambahan/)
- [API Contract lama](docs/API_CONTRACT.md) dan wireframe disimpan sebagai referensi historis, bukan spesifikasi v2.

Hasil pengujian integrasi 14 Desember 2026: 62 tes otomatis backend lulus dan 37 pemeriksaan manual lulus. Build frontend/backend berhasil dan audit dependensi saat pengujian melaporkan 0 vulnerabilities. Ini bukan jaminan tidak adanya bug atau kerentanan.

**Peringatan:** `npm test` menghapus schema `findit_upload` pada `TEST_DATABASE_URL`. Gunakan database disposable khusus tes, bukan database demo, development aktif, atau produksi. Lihat panduan pengujian sebelum menjalankannya.

## Kolaborasi Git

Branch fitur `feat/*` → pull request dan review ke `dev/brief-compliance` → PR integrasi ke `main`. PR integrasi mencakup fondasi database, UI publik (#11), UI admin (#13, #14), dan API transaksi (#15). Jangan commit `.env`, token/password, file database, `node_modules`, `dist`, ataupun foto upload yang berisi data pribadi. Simpan foto demo pada storage lokal yang sesuai dengan referensi database.
