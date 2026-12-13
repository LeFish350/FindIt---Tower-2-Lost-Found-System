# FindIt — API Contract v2.0 (Sprint Brief Compliance)

Tanggal: 13 Desember 2026 | Baseline: `8ac62b0` | PIC: Mahrinza

**Status: usulan kontrak implementasi untuk disepakati tim; belum merupakan API yang sudah berjalan.** Dokumen ini mengubah bagian terkait workflow dari `docs/API_CONTRACT.md` v1.1. Ketentuan lain tetap berlaku. Tujuan: memenuhi brief dosen tanpa mengganti seluruh kontrak MVP.

## 1. Proses bisnis dan akses

Admin mencatat laporan barang temuan yang diterima petugas, memverifikasi laporan, lalu mencatat penyerahan kepada pemilik. Pengunjung mencari barang tanpa login. Tidak ada akun mahasiswa atau pengajuan klaim online dalam sprint ini.

| Status | Label | Publik | Tindakan yang diizinkan |
|---|---|---|---|
| REPORTED | Menunggu Verifikasi | Tidak | Edit metadata/foto/tag, terima atau tolak |
| AVAILABLE | Belum Diambil | Ya | Edit metadata/foto/tag, serahkan |
| REJECTED | Ditolak | Tidak | Arsipkan |
| RETURNED | Sudah Diambil | Ya | Arsipkan |
| ARCHIVED | Diarsipkan | Tidak | Lihat internal; pengarsipan ulang idempoten |

Transisi: REPORTED → AVAILABLE atau REJECTED; AVAILABLE → RETURNED; RETURNED/REJECTED → ARCHIVED. Status CLAIM_PENDING dan APPROVED_FOR_PICKUP tidak dipakai dalam alur baru. Tidak ada RETURNED → AVAILABLE. PATCH metadata tidak menerima `status` (400). Status akhir tidak boleh diedit lewat form biasa (409). Semua mutasi membutuhkan JWT admin. Verifikasi dan serah-terima tidak boleh terjadi dua kali; perubahan bersyarat atas status tersimpan dan transaksi database wajib.

## 2. Kompatibilitas HTTP

Base URL dev default `http://localhost:3000`; frontend `http://localhost:5173`, tetap configurable. Auth `Authorization: Bearer <access_token>`; login v1.1 tetap sama. Error JSON `{ "error": "pesan" }`. 400 input invalid, 401 tanpa token/token invalid, 404 ID tidak ada/tidak boleh terlihat publik, 409 konflik status, 500 kegagalan internal. Tetap gunakan aturan validasi ukuran/format foto dan field dari v1.1.

```ts
type ItemStatus = 'REPORTED' | 'AVAILABLE' | 'REJECTED' | 'RETURNED' | 'ARCHIVED';
interface PublicItem {
  id: string; name: string; description: string; category: string;
  found_location: string; floor: number | null; found_at: string;
  status: ItemStatus; image_url: string;
  tags: string[]; // tambahan: nama tag, [] bila kosong
}
interface ItemListResponse {
  data: PublicItem[];
  pagination: { page: number; limit: number; total: number; total_pages: number };
}
```

`category` tetap nama string; `found_at` YYYY-MM-DD; `image_url` path relatif atau string kosong. Response item publik tidak berisi identitas pemilik, catatan verifikasi internal, atau log. Public list dan detail wajib allowlist AVAILABLE/RETURNED. `scope=admin` tidak pernah membuka data internal; route admin terpisah.

## 3. Endpoint

| Method | Path | Akses | Sukses |
|---|---|---|---|
| POST | /api/auth/login | Publik | 200 token lama |
| GET | /api/items dan /api/items/search | Publik | 200 ItemListResponse |
| GET | /api/items/:id | Publik | 200 PublicItem |
| GET | /api/categories | Publik | 200 `{data: string[]}` |
| GET | /api/admin/tags | Admin | 200 `{data: string[]}` |
| GET | /api/admin/items | Admin | 200 ItemListResponse |
| GET | /api/admin/items/:id | Admin | 200 PublicItem (semua status) |
| POST | /api/items | Admin | 201 PublicItem REPORTED |
| PATCH | /api/items/:id | Admin | 200 PublicItem |
| PATCH | /api/items/:id/verify | Admin | 200 PublicItem |
| POST | /api/items/:id/claim | Admin | 200 PublicItem |
| DELETE | /api/items/:id | Admin | 200 PublicItem ARCHIVED |
| GET | /api/admin/dashboard/summary | Admin | 200 summary |
| POST | /api/admin/import | Admin | 200 ringkasan impor v1.1 |
| GET | /uploads/items/:filename | Publik | 200 WebP sesuai kebijakan foto |

Foto barang nonpublik sebaiknya dilindungi juga, atau jangan dipakai sebagai tempat menyimpan bukti identitas. Foto katalog lama bersifat cacheable; arsip tidak menjamin salinan cache terhapus. Jangan upload identitas atau informasi sensitif sebagai foto katalog.

### List dan sorting

Pertahankan `keyword`, `category`, `floor`, `location`, `date_from`, `date_to`, `status`, `page` (default 1), `limit` (default 12, maksimum 100). Tambahkan `sortBy` dengan nilai `newest`, `oldest`, `name_asc`. Tanpa sortBy: pertahankan ranking keyword (nama exact/prefix/contains, deskripsi, tag) dan terbaru seperti v1.1. Jika sortBy eksplisit, urutkan semua hasil sesuai pilihan sebelum pagination dengan tie-breaker ID yang stabil. Filter AND, keyword case-insensitive termasuk tag dan pencocokan literal `%`/`_`. Status internal ditolak di filter publik. Total dihitung setelah filter sebelum pagination. Dropdown kategori tetap endpoint lama.

### Create/edit dan tag

Multipart lama: `name`, `category`, `found_location`, `floor`, `found_at`, `description` opsional, `photo` wajib create / opsional edit. Tambahan `tags` opsional berupa satu field teks JSON array nama tag, contoh `["tumbler","hitam"]`. Trim, lowercase, deduplikasi, maksimal 20 tag, 60 karakter per tag; malformed ditolak 400. Create tanpa tags = []; edit tanpa tags mempertahankan tag lama; `[]` menghapus semua tag. Kategori baru tetap bisa dibuat tanpa duplikasi case-insensitive. Create selalu REPORTED, termasuk log dan relasi tag dalam transaksi. PATCH hanya REPORTED/AVAILABLE, tidak mengubah status. File storage tetap di luar transaksi DB; pertahankan kompensasi cleanup dan penanganan commit ambigu.

### Verifikasi

`PATCH /api/items/:id/verify` JSON `{ "action": "APPROVE", "note": "opsional" }` atau action REJECT. Note opsional max 1000 karakter. Status wajib REPORTED; ID tidak ada 404, action invalid 400, status sudah berubah 409. Transaksi: update bersyarat REPORTED → AVAILABLE/REJECTED, tulis log ITEM_VERIFIED atau ITEM_REJECTED (actor, status_from, status_to, note). Return PublicItem.

### Serah-terima

`POST /api/items/:id/claim` JSON `{ "claimant_name": "Nama", "claimant_contact": "NRP atau kontak", "proof_description": "Ciri barang yang diverifikasi" }`. Tiga field wajib string nonkosong; batas 120, 120, 1000 karakter. Admin mencatat identitas minimum dan bukti ciri, tanpa foto kartu identitas. ID tidak ada 404; status bukan AVAILABLE atau klaim sudah berhasil 409. Transaksi: update bersyarat AVAILABLE → RETURNED, buat satu record claims (APPROVED, reviewed_by admin, reviewed_at waktu transaksi), tulis log ITEM_RETURNED. Semua rollback jika gagal. Database wajib menjaga maksimal satu klaim APPROVED per item. Jangan tampilkan data pribadi pada response publik atau ringkasan log. Return PublicItem.

### Archive dan import

DELETE hanya dari RETURNED/REJECTED, ARCHIVED idempoten tanpa log duplikat; status lain 409. CSV historis tetap admin-only dengan kontrak lama: AVAILABLE/RETURNED dan tags, foto/lantai boleh kosong; ini jalur khusus data historis tepercaya, bukan jalur serah-terima baru. Catat ITEM_IMPORTED, jangan membuat identitas klaim palsu. Dokumentasikan pengecualian data historis dan jangan memakai impor sebagai skenario utama demo. Dry-run tidak mengubah data. Seed demo boleh membuat contoh kelima status dengan data sintetis dan log konsisten.

### Dashboard

`GET /api/admin/dashboard/summary` (JWT) mengembalikan:

```json
{
  "total": 13,
  "by_status": {"REPORTED": 2, "AVAILABLE": 6, "REJECTED": 1, "RETURNED": 3, "ARCHIVED": 1},
  "by_category": [{"category": "Elektronik", "count": 4}],
  "recent_logs": [{"id": "1", "item_id": "UUID", "item_name": "Charger", "action": "ITEM_RETURNED", "status_from": "AVAILABLE", "status_to": "RETURNED", "created_at": "2026-12-13T07:00:00Z"}]
}
```

Angka di atas ilustratif; by_category harus mencakup semua kategori dengan barang dan jumlahnya menjumlah ke total. Hitung seluruh record termasuk arsip, bukan halaman pertama; gunakan snapshot transaksi yang konsisten. Semua status muncul walau nol. recent_logs maksimal 10 terbaru, ID bigint diserialisasi string; tidak menyertakan detail privat. Frontend refresh saat mount, setelah mutasi terkait, saat fokus kembali, dan polling 15 detik saat dashboard terbuka; cleanup saat unmount.

## 4. Model database dan kepemilikan

Prisma + PostgreSQL pada database/branch pengembangan kosong, terpisah dari database lama. Pertahankan 7 tabel: categories (integer ID), items (UUID), item_images (item_id PK), tags (integer ID), item_tags (PK gabungan), claims (UUID), activity_logs (bigint ID). Gunakan mapping nama tabel/kolom lama; status item baru dibatasi ke 5 nilai. Pertahankan date, floor nullable 1–11, constraint kategori case-insensitive, tag lowercase, foreign key, indeks katalog dan unique partial index satu klaim APPROVED. Constraint yang tidak dapat diekspresikan Prisma schema dimasukkan ke SQL migration. Prisma Migrate menjadi pemilik schema; legacy openStore tidak boleh menjalankan schema.sql pada database Prisma. Jangan migrate reset pada database berisi data. .env tidak boleh di-commit; bagikan hanya .env.example dengan placeholder.

| PIC | Branch | Kepemilikan |
|---|---|---|
| Mahrinza | feat/db-prisma | backend/prisma/, prisma client/config, backend/package*.json, .env.example, kontrak, migrasi, seed |
| Rifki | feat/api-transactions | backend/src/store.ts, app.ts, item.ts, query.ts, csv.ts, server.ts, backend/test/; koordinasi bila perlu perubahan dependencies/schema |
| Wawa | feat/ui-public-tailwind | frontend/package*.json, Tailwind/PostCSS config, CSS entry, shared types/services/mock data, Home/Catalog/ItemDetail dan komponen publik |
| Senna | feat/ui-admin-dashboard | AdminDashboard/AdminItems/AdminItemForm, komponen admin baru, dokumentasi final; koordinasi shared service dengan Wawa |

Semua branch berangkat dari dev/brief-compliance. Urutan PR: fondasi Prisma → backend API → public UI → admin UI; sinkronkan branch aktif dari branch integrasi sebelum merge. main tetap stabil sampai end-to-end lulus. Wawa dapat mulai Tailwind/tipe; Senna UI; Rifki desain service berdasarkan kontrak sambil menunggu client. Jangan self-merge source code tanpa review lead.

## 5. Acceptance tests

- Positive: create REPORTED tidak tampak publik; approve → AVAILABLE tampil publik; claim → RETURNED; satu record klaim dan log; archive → tidak tampil publik.
- Decision: REPORTED → REJECTED, tetap tidak tampil publik.
- Negative: approve/claim ulang atau dari status salah → 409, tidak ada record/log tambahan; dua request serah-terima bersamaan hanya satu sukses; paksa kegagalan tulis log dalam test terisolasi dan verifikasi rollback status + klaim.
- Public detail dan list hanya AVAILABLE/RETURNED; admin route 401 tanpa token; data identitas tidak muncul di response publik.
- Dashboard cocok dengan count seluruh data (lebih dari satu halaman), berubah otomatis, per kategori dan status benar.
- Regression: login, upload 5 MiB, format/metadata validation, edit, tag search, sorting, pagination, import dry-run, frontend build dan mobile. Adaptasi test yang mengharapkan status/transisi v1.1; jangan mengklaim 40/40 lama sebagai hasil v2.
- Bukti final di docs/testing dan README: skenario UI positive/negative, rollback, dashboard, ERD/migration/seed, kontribusi tim, panduan run. Gunakan data sintetis dan sensor password/token.
