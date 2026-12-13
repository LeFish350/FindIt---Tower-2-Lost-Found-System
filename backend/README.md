# FindIt — Backend v2

Express + TypeScript, PostgreSQL/Neon, Prisma ORM, JWT, Multer dan Sharp. Backend adalah sumber data dan aturan bisnis; frontend tidak mengakses database secara langsung.

## Setup

Gunakan Node.js 22.12+ yang kompatibel dengan dependensi (Node.js 24.16.0 digunakan saat integrasi). Dari folder `backend`:

```powershell
npm ci
npm run setup
```

Setup membuat `.env` dengan hash scrypt dan kunci JWT serta mencetak password awal. Simpan password secara privat. Buka `.env` secara lokal dan lengkapi konfigurasi berikut sesuai `.env.example`:

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | Wajib, PostgreSQL development; pooled atau direct URL runtime |
| `DIRECT_URL` | Direct URL untuk migrasi, database/branch yang sama dengan runtime |
| `PORT` | Default 3000 |
| `FRONTEND_ORIGIN` | Default http://localhost:5173 |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `TOKEN_SECRET` | Dibuat oleh setup, khusus server |
| `UPLOAD_DIR` | Direktori foto persisten; default `uploads` |
| `TEST_DATABASE_URL` | Database disposable khusus tes; lihat panduan pengujian |

PGlite tidak lagi didukung sebagai fallback. Pastikan target koneksi bukan produksi sebelum migrasi. Migrasi Prisma menjadi acuan schema; jangan memakai `db/schema.sql` untuk menggantikan migrasi. Untuk database lama yang masih mempunyai status obsolete, rekonsiliasi data terlebih dahulu sebelum menerapkan migration status v2.

```powershell
npm run db:migrate
npm run build
npm start
```

Alternatif untuk pengembangan setelah `.env` dan migrasi siap: `npm run dev`. Untuk database development baru, `npm run seed:v2` setelah migrasi menambah 12 data sintetis, melewati ID seed yang sudah ada. Tidak wajib dijalankan pada demo yang sudah terisi. Seed bukan backup foto.

Jika password perlu diganti, hentikan server, jalankan `npm run setup -- --rotate`, simpan password baru, kemudian mulai ulang server dan login ulang. Rotasi memperbarui hash password dan kunci JWT, bukan data barang.

## REST API aktif

Acuan lengkap: [API Contract v2](../docs/API_CONTRACT_V2.md).

| Method dan path | Akses / fungsi |
|---|---|
| `POST /api/auth/login` | Login, JWT |
| `GET /api/items`, `GET /api/items/search` | Katalog publik, filter, sorting, pagination |
| `GET /api/items/:id` | Detail publik |
| `GET /api/categories` | Kategori publik |
| `GET /api/admin/items`, `GET /api/admin/items/:id` | Admin, semua status |
| `GET /api/admin/tags` | Admin, daftar tag |
| `GET /api/admin/dashboard/summary` | Admin, agregasi dan aktivitas |
| `POST /api/items` | Admin, buat laporan REPORTED |
| `PATCH /api/items/:id` | Admin, edit metadata/foto pada REPORTED atau AVAILABLE |
| `PATCH /api/items/:id/verify` | Admin, APPROVE atau REJECT |
| `POST /api/items/:id/claim` | Admin, serah-terima AVAILABLE menjadi RETURNED |
| `DELETE /api/items/:id` | Admin, arsip RETURNED atau REJECTED |
| `POST /api/admin/import` | Admin, impor historis |
| `GET /uploads/items/:filename` | Foto katalog WebP |

Request admin menggunakan `Authorization: Bearer <access_token>`. Login JSON berisi `username` dan `password`. Error JSON berbentuk `{"error":"..."}`. Input tidak valid: 400; token tidak sah/tidak tersedia: 401; barang tidak ditemukan atau tidak publik: 404; konflik status: 409. Batas upload dapat menghasilkan 413, format tidak didukung 415. Lihat kontrak untuk rincian.

## Upload dan workflow

Create memakai `multipart/form-data`: `name`, `category`, `found_location`, `floor` (1–11), `found_at` (YYYY-MM-DD), `description` opsional, `photo` wajib (JPEG/PNG/WebP maksimal 5 MiB), `tags` opsional (field teks JSON array, mis. `["hitam","tumbler"]`). Tag dinormalisasi dan dideduplikasi, maksimal 20 tag, masing-masing 60 karakter. Edit menggunakan multipart, foto opsional; `status` tidak diterima oleh PATCH metadata.

Verifikasi memakai JSON `{"action":"APPROVE"}` atau `{"action":"REJECT"}` dengan `note` opsional. Klaim memakai JSON dengan `claimant_name`, `claimant_contact` dan `proof_description` yang wajib diisi. Klaim bersamaan tidak boleh menghasilkan lebih dari satu klaim sah. Transisi status, klaim, dan log terkait dijaga dalam transaksi DB.

Sharp memvalidasi isi gambar, menyesuaikan orientasi, resize hingga sisi terpanjang 2048 px dan menghasilkan WebP. File menggunakan UUID di `uploads/items/`. Database menyimpan referensi URL relatif. File berada di luar transaksi SQL sehingga cleanup/rekonsiliasi dilakukan oleh backend sesuai hasil commit. Cadangkan database beserta storage foto; akses ke database saja tidak memulihkan foto yang tersimpan pada laptop lain.

Foto katalog bersifat publik melalui URL file, termasuk kemungkinan URL lama setelah arsip. Jangan unggah bukti identitas atau data pribadi ke storage katalog. Data pengambil tidak dikirim melalui API publik.

## Postman

Gunakan base URL `http://localhost:3000` dan token admin lokal. Collection `FindIt.postman_collection.json` berasal dari baseline; sesuaikan request dengan kontrak v2 sebelum menjalankannya. Setelah create, verifikasi APPROVE terlebih dahulu agar detail terlihat publik. Jangan mengekspor collection/environment dengan password atau token asli.

## Pengujian

Baca [panduan testing](../docs/TESTING_BACKEND.md) sebelum `npm test`. Database tes wajib terpisah karena schema aplikasi di-reset. Untuk inspeksi tanpa reset, `npm run build` dan `npm audit` tidak membutuhkan penghapusan data demo. Gunakan `npm run db:studio` hanya setelah memastikan target database yang benar.
