# FindIt — Wireframe UI/UX

**Deliverable:** wireframe halaman detail barang, dashboard admin, dan form pengelolaan barang
**PIC:** Senna — Frontend Developer
**Prioritas:** High
**Versi:** Draft 1 · 9 Desember 2026

Wireframe ini adalah rancangan layar (mid-fi) sebelum implementasi React. Fokusnya struktur
informasi, hierarki aksi, dan kesesuaian field dengan database — bukan visual final.

## Cara membuka

Buka `index.html` langsung di browser. Semua file statis, tanpa dependency dan tanpa build.

```powershell
# opsional, jika ingin lewat local server
cd docs/wireframes
npx serve .
```

Tombol **Sembunyikan anotasi** di kanan atas menyembunyikan label sumber data/API/validasi
saat wireframe dipresentasikan.

## Daftar layar

| File | Layar | Rute React target |
|---|---|---|
| `index.html` | Ikhtisar, legenda anotasi, pemetaan database | — |
| `item-detail.html` | Detail barang publik + varian status/login | `/items/:id` (belum ada) |
| `admin-dashboard.html` | Dashboard admin (statistik, barang terbaru, klaim, aktivitas) | `/admin` |
| `admin-items.html` | Tabel kelola barang (cari, filter, edit, arsip) | `/admin/items` |
| `admin-item-form.html` | Form tambah + varian mode edit | `/admin/items/new`, `/admin/items/:id/edit` |

## Prinsip desain

- **Data-driven.** Setiap elemen yang menampilkan data diberi anotasi kolom database, misalnya
  `items.name` atau `item_images.image_url`.
- **Selaras dengan kontrak API.** Nama field memakai `snake_case` dan bentuk `PublicItem`;
  API mengirim nama kategori, bukan `category_id`.
- **Aman untuk publik.** Detail publik tidak menampilkan `created_by`, `created_at`/
  `updated_at`, data pemohon klaim, atau `proof_description`.
- **Aksesibel & responsif.** Label form eksplisit, status tidak hanya dibedakan warna,
  layout menumpuk di layar kecil, dan tombol utama punya hierarki jelas.
- **Konsisten dengan frontend yang ada.** Palet memakai variabel dari
  `frontend/src/styles/global.css` (biru abu + aksen kuning) dan komponen publik yang sudah
  ada (`PublicNavbar`, `ItemThumbnail`, grid katalog).

## Pemetaan database → UI

Sumber: `backend/db/schema.sql` (schema aktual). Dokumen konsep §11.1 menjadi acuan awal,
tetapi wireframe mengikuti kolom yang benar-benar ada di schema.

| Tabel / kolom | Layar | Perlakuan UI |
|---|---|---|
| `items.id` | Detail, tabel, edit | Read-only; UUID. |
| `items.name` | Semua | Wajib, maks. 120 karakter. |
| `items.description` | Detail, form | Opsional, maks. 1000; fallback teks di detail. |
| `items.category_id` → `categories.name` | Semua | Select kategori; API memakai nama kategori. |
| `items.found_location` | Semua | Wajib, maks. 160 karakter. |
| `items.floor` | Detail, tabel, form | 1–11 atau `null` → “Tidak dicatat”. |
| `items.found_at` | Semua | `YYYY-MM-DD`, tampil `id-ID`. |
| `items.status` | Detail, dashboard, tabel, edit | `AVAILABLE`, `CLAIM_PENDING`, `APPROVED_FOR_PICKUP`, `RETURNED`, `ARCHIVED`. |
| `items.created_by` | Form edit | Read-only, hanya admin; belum diekspos `PublicItem`. |
| `items.created_at` / `updated_at` | Form edit | Read-only, hanya admin; perlu field/endpoint tambahan. |
| `item_images.image_url` | Semua | Satu foto per barang, WebP, URL relatif. |
| `tags.name`, `item_tags` | Pencarian (bukan kolom tampil) | Alias pencarian (mis. “botol minum”); belum diekspos di API/form. |
| `claims.claimant_name`, `claimant_contact`, `proof_description` | Detail (CTA), dashboard | **Belum ada endpoint**; data privat, tidak tampil publik. |
| `claims.status`, `admin_note`, `reviewed_by`, `created_at`, `reviewed_at` | Dashboard | Status PENDING / NEED_INFO / APPROVED / REJECTED. |
| `activity_logs.actor`, `action`, `entity_type`, `entity_id`, `detail`, `created_at` | Dashboard | Data ditulis backend; endpoint baca belum ada. |

Tidak ada tabel `lost_reports` pada schema aktual, sehingga kartu “laporan kehilangan” pada
dokumen konsep tidak dimasukkan ke dashboard. Dashboard memakai status barang + klaim.

## Keputusan yang diambil

1. **Status saat create dikunci `AVAILABLE`.** Kontrak API §7 melarang klien mengirim status
   saat create. Form create menampilkan status sebagai field read-only.
2. **Edit status dibatasi `AVAILABLE` ↔ `RETURNED`.** Mengikuti `PATCH_TRANSITIONS` di
   `backend/src/store.ts`. `CLAIM_PENDING` dan `APPROVED_FOR_PICKUP` dikelola alur klaim,
   bukan diedit manual.
3. **Arsip bukan hapus permanen.** `DELETE /api/items/:id` sudah mengubah status menjadi
   `ARCHIVED` (soft archive). Baris arsip tetap tampil di admin, tidak tampil di publik, dan
   tidak dapat diedit (409).
4. **Klaim dan activity log belum aktif di UI.** Tabel `claims` dan `activity_logs` sudah ada di
   schema dan backend menulis log, tetapi belum ada endpoint klaim maupun endpoint baca log.
   Panel dashboard ditandai *rancangan*; CTA klaim menunggu endpoint.
5. **`items.color` tidak dimasukkan.** Kolom ini hanya ada di dokumen konsep, tidak ada di
   schema/API aktual.
6. **Tag tidak dimasukkan ke form.** `tags`/`item_tags` dipakai pencarian dan import CSV, tetapi
   belum ada di `PublicItem` maupun `POST /api/items`. Tambahkan setelah kontraknya disepakati.
7. **Statistik dashboard dihitung dari daftar admin.** Belum ada endpoint statistik; total per
   status dapat diambil dari `pagination.total` dengan filter `status`.

## Status endpoint yang dipakai wireframe

| Endpoint | Status |
|---|---|
| `GET /api/items`, `GET /api/items/search` | Tersedia (search, filter, pagination). |
| `GET /api/items/:id` | Tersedia; `ARCHIVED` → 404. |
| `POST /api/items` | Tersedia (multipart, foto wajib). |
| `GET /api/categories` | Tersedia. |
| `GET /api/admin/items` | Tersedia (termasuk arsip). |
| `DELETE /api/items/:id` | Tersedia (soft archive). |
| `POST /api/admin/import` | Tersedia (CSV, `dry_run`). |
| `PATCH /api/items/:id` | **Rencana**; logika `store.update` sudah ada, route belum didaftarkan. |
| `GET/POST /api/claims`, `GET /api/admin/claims` | **Rencana**; tabel `claims` sudah ada. |
| `GET /api/admin/activity` | **Rencana**; data `activity_logs` sudah ditulis. |
| Endpoint statistik dashboard | Tidak ada; pakai `pagination.total`. |

Catatan: `docs/API_CONTRACT.md` masih menandai beberapa endpoint sebagai “Rencana”. Tabel di
atas mengikuti implementasi aktual di `backend/src/app.ts` (per commit `663b522`).

## State yang dirancang

- **Detail barang:** tersedia, klaim diperiksa, siap diambil, sudah diambil, arsip/404,
  belum login, loading, error.
- **Dashboard:** data normal, kosong, loading, gagal memuat.
- **Kelola barang:** hasil normal, filter tanpa hasil, halaman di luar hasil, barang arsip,
  konfirmasi arsip, error 401/403/400.
- **Form:** default, error per field, menyimpan, sukses, foto terlalu besar/format salah,
  mode edit dengan foto lama.

## Langkah implementasi berikutnya

1. Buat `AdminLayout` (sidebar + top bar) dan routing `/admin`, `/admin/items`,
   `/admin/items/new`, `/admin/items/:id/edit`.
2. Bangun `StatCard`, `DataTable`, `FilterBar`, `ConfirmDialog`, dan `ItemForm`; pakai ulang
   `PublicNavbar`, `ItemThumbnail`, dan token warna dari `global.css`.
3. Hubungkan daftar + statistik ke `GET /api/admin/items`, create ke `POST /api/items`, dan
   arsip ke `DELETE /api/items/:id`.
4. Daftarkan route `PATCH /api/items/:id` (pakai `store.update`) sebelum menghubungkan form edit.
5. Tambahkan endpoint klaim + activity log, lalu sambungkan panel dashboard dan CTA detail.

## Referensi

- Dokumen konsep FindIt §7, §9, §10, §11, §14.
- `docs/API_CONTRACT.md` §2–10.
- `backend/db/schema.sql`, `backend/src/store.ts`, `backend/src/query.ts`.
- `frontend/src/styles/global.css`, `frontend/src/components/`.
