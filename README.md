# FindIt — Tower 2 Lost & Found System

> Lost Something? Find It Here.

Final project Pemrograman Web — website katalog dan pengelolaan barang temuan Tower 2 ITS.

Repository ini melanjutkan backend upload yang telah diuji sebelumnya; bukan scaffold backend baru. Perencanaan mengikuti TRACKER FP PEMWEB (6 Desember 2026).

## Tim

| Anggota | Peran |
|---|---|
| Mahrinza | Tech Lead & Backend Lead — arsitektur, kontrak API, integrasi, code review |
| Rifki | Database & Backend Developer — schema, query, integrasi PostgreSQL |
| Nazwa | Frontend Lead — homepage, katalog, pencarian, filter dan user flow |
| Senna | Frontend Developer — card/detail, admin UI, form dan testing |

## Struktur repository

```text
FindIt/
├── backend/          # Express + TypeScript; source baseline asli
│   ├── src/
│   ├── db/
│   ├── scripts/
│   ├── test/
│   └── README.md
├── frontend/         # Ruang kerja Nazwa dan Senna; belum ada source React
├── docs/
│   ├── SYSTEM_ARCHITECTURE.md
│   └── API_CONTRACT.md
├── .gitignore
└── README.md
```

## Dokumentasi (deliverable 6 Desember)

- [System Architecture](docs/SYSTEM_ARCHITECTURE.md) — arsitektur, batas modul, alur data, struktur folder dan keputusan integrasi.
- [API Contract](docs/API_CONTRACT.md) — endpoint aktual dan rancangan endpoint berikutnya, tipe data, format upload, search/filter, autentikasi, error dan acceptance criteria.
- [Backend setup dan Postman](backend/README.md) — dokumentasi baseline asli.

Status dokumen: draft teknis siap direview tim, belum dinyatakan disepakati. Jangan menganggap endpoint yang direncanakan sudah berjalan.

## Jalankan backend (Windows PowerShell)

Node.js >= 22.12.0 diperlukan. Buka terminal dari root repo:

```powershell
cd backend
npm ci
npm run setup
npm run dev
```

Simpan kredensial demo yang muncul saat setup secara lokal. Jangan kirim password atau token ke grup dan jangan commit `.env`. Backend berjalan pada `http://localhost:3000`; CORS default mengizinkan `http://localhost:5173`. PGlite dipakai untuk demo lokal tanpa instalasi PostgreSQL. Ketika database tim tersedia, sepakati skema dengan Rizki sebelum mengisi `DATABASE_URL`.

Pengujian:

```powershell
# Dari folder backend, di terminal terpisah jika diperlukan
npm test
```

Koleksi Postman: `backend/FindIt.postman_collection.json`. Isi password secara lokal, lalu jalankan login, tambah barang, detail dan foto.

## Status baseline

- Tersedia: login admin demo, upload foto, validasi input, WebP, penyimpanan SQL dan filesystem, detail barang, penyajian foto publik.
- Belum tersedia di backend: daftar, search, filter, pagination, edit, arsip. Kontraknya ada di dokumentasi.
- Frontend React dan database final milik tim belum disertakan. Integrasi belum terverifikasi.
- Riwayat pengujian Codex: 10/10 PGlite dan 10/10 PostgreSQL 17 (bukan hasil tes ulang repository ini).

## Kolaborasi Git

Gunakan satu repo, branch `main` untuk perubahan yang telah ditinjau; kerjakan fitur pada branch terpisah. Contoh: `feat/backend-item-list`, `feat/database-schema`, `feat/public-catalog`, `feat/admin-ui`. Buka pull request ke `main` dan minta review sebelum merge. Untuk perubahan kontrak API/skema, diskusikan dengan anggota terdampak dan perbarui dokumentasi dalam PR yang sama.

Jangan commit `node_modules`, `dist`, `.env`, token/password, database lokal, foto upload, atau data historis yang memuat identitas. Gunakan data dummy untuk pengujian.

## Publikasi repository

Repository ini sudah dapat dijadikan repository Git lokal. Buat repository kosong bernama `FindIt` di GitHub (disarankan private untuk tahap pengerjaan), tanpa README tambahan. Dari root folder, jalankan:

```powershell
git remote add origin https://github.com/USERNAME/FindIt.git
git push -u origin main
```

Ganti `USERNAME` dengan username pemilik repository. Undang tiga anggota sebagai collaborator melalui Settings > Collaborators. Jika `origin` sudah ada, periksa `git remote -v` sebelum mengubahnya.
