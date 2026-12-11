# FindIt — API Contract

**Deliverable:** API Contract · 6 Desember 2026  
**PIC:** Mahrinza — Tech Lead & Backend Lead  
**Status:** v1.1 — pembaruan CRUD dan integrasi MVP (11 Desember 2026); pengujian regresi penuh diperlukan sebelum merge backend.

## 1. Ketentuan umum

- Development base URL: `http://localhost:3000`. Frontend default: `http://localhost:5173`. Gunakan base URL konfigurasi, bukan hardcode produksi.
- API prefix `/api`; respons data dan error berupa JSON. Foto katalog disajikan di `/uploads/items/` sebagai `image/webp`.
- HTTP method sesuai tabel. Request JSON menggunakan `Content-Type: application/json`; request file menggunakan `multipart/form-data` dari browser `FormData` (jangan set boundary sendiri).
- Public read tanpa token; admin write dan daftar admin menggunakan `Authorization: Bearer <access_token>`. Token demo berlaku 3600 detik. Jangan gunakan password/token contoh sebagai kredensial nyata.
- Nama field memakai snake_case sesuai baseline. ID barang UUID string, tanggal kalender `YYYY-MM-DD`, lantai integer 1–11 atau null, kategori string nama kategori. API tidak mengekspos `created_by`, hash, data privat atau proof.

## 2. Endpoint dan status implementasi

| Method | Endpoint | Akses | Hasil sukses | Status |
|---|---|---|---|---|
| POST | `/api/auth/login` | Publik | 200 token | Aktual (demo) |
| GET | `/api/items` | Publik | 200 daftar & pagination | Aktual |
| GET | `/api/items/search` | Publik | 200 daftar & pagination (alias) | Aktual |
| GET | `/api/items/:id` | Publik | 200 PublicItem | Aktual; arsip 404 |
| POST | `/api/items` | Admin | 201 PublicItem | Aktual |
| PATCH | `/api/items/:id` | Admin | 200 PublicItem | Aktual pada patch v1.1 |
| DELETE | `/api/items/:id` | Admin | 200 PublicItem berstatus ARCHIVED | Aktual |
| GET | `/api/admin/items` | Admin | 200 daftar & pagination, termasuk arsip | Aktual |
| GET | `/api/categories` | Publik | 200 daftar kategori | Aktual |
| GET | `/uploads/items/:filename` | Publik | 200 image/webp | Aktual |

Pendaftaran route `/api/items/search` harus sebelum `/api/items/:id`. Tidak ada endpoint dashboard statistik khusus yang wajib pada MVP; total per status dapat dibaca dari metadata daftar admin dengan filter status. Login menggunakan akun demo sampai model users disepakati. Import CSV sudah tersedia melalui `POST /api/admin/import` (admin, text/csv, `?dry_run=true` untuk pratinjau); report lost, claim dan notifikasi di luar MVP.

## 3. Struktur data bersama

```ts
// Aktual pada backend/src/item.ts; tipe kontrak untuk frontend
export interface PublicItem {
  id: string;              // UUID
  name: string;
  category: string;        // nama kategori, bukan category_id
  description: string;     // string kosong bila tidak diisi
  found_location: string;
  floor: number | null;
  found_at: string;        // YYYY-MM-DD
  status: string;          // baseline; enum target di bawah
  image_url: string;       // path relatif; string kosong untuk barang tanpa foto
}

// Aktual (list/search/admin list)
export interface ItemListResponse {
  data: PublicItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;         // total hasil setelah filter, sebelum limit
    total_pages: number;   // ceil(total / limit), 0 jika tidak ada hasil
  };
}

export interface ApiError { error: string }
```

Contoh satu objek barang (dummy, UUID valid secara format):

```json
{
  "id": "4a80af55-553b-4485-a1bd-7ea2d5da521b",
  "name": "Tumbler hitam",
  "category": "Botol minum",
  "description": "Botol minum hitam",
  "found_location": "Koridor Tower 2",
  "floor": 7,
  "found_at": "2026-12-01",
  "status": "AVAILABLE",
  "image_url": "/uploads/items/3f4a7da2-9006-4ce3-972d-b2c71b56a0cf.webp"
}
```

Data di atas disebut `PublicItem` dalam contoh berikut. URL dummy bukan file aktual yang dapat diakses. UI menggunakan fallback gambar saat request gagal.

### Status barang

| Nilai | Arti | Cakupan |
|---|---|---|
| AVAILABLE | Barang tersedia | Default aktual; MVP |
| RETURNED | Barang sudah diambil | Aktual; MVP |
| ARCHIVED | Barang diarsipkan | Aktual; MVP |
| CLAIM_PENDING | Klaim diperiksa | Tambahan ketika claim tersedia |
| APPROVED_FOR_PICKUP | Klaim disetujui | Tambahan ketika claim tersedia |

MVP: AVAILABLE, RETURNED, ARCHIVED. Schema memiliki CHECK untuk kelima status pada tabel di atas, tetapi dua status klaim disimpan untuk fitur lanjutan. Filter publik hanya menerima AVAILABLE/RETURNED; admin dapat memfilter kelima status. Arsip tidak muncul pada public list/detail; foto katalog yang sudah dipublikasikan bukan foto privat dan URL lama mungkin masih bisa diakses (cache/static). Jangan mengandalkan arsip sebagai pencabutan akses foto sensitif.

## 4. Login admin — aktual

`POST /api/auth/login`

```json
{"username":"admin","password":"<PASSWORD_LOKAL>"}
```

200 OK:

```json
{"access_token":"<JWT>","token_type":"Bearer","expires_in":3600}
```

400 jika input salah/malformed; 401 jika kredensial salah; 429 setelah rate limit (15 percobaan gagal per 15 menit per IP). JSON dibatasi 4 KiB. Token HS256 role admin; verifikasi issuer/audience, subject, expiry dan role. UI menangani 401 dengan kembali login, logout dengan membuang token lokal; baseline belum mempunyai endpoint logout/revoke/refresh. Rotasi TOKEN_SECRET membuat token lama tidak valid setelah restart.

## 5. Daftar barang, Smart Search, filter — aktual

`GET /api/items` atau `GET /api/items/search` (alias identik).

Semua parameter opsional. Nama kategori adalah nama yang digunakan oleh form/DB, bukan slug atau ID. Untuk kebutuhan filter lokasi dan lantai, keduanya didukung.

| Parameter | Tipe | Aturan (usulan) |
|---|---|---|
| keyword | string | trim, kosong dianggap tidak ada; maks. 120 karakter |
| category | string | nama kategori; exact case-insensitive, maks. 80 |
| floor | integer | 1–11 |
| location | string | substring lokasi case-insensitive, maks. 160 |
| date_from | date | YYYY-MM-DD, batas awal inklusif |
| date_to | date | YYYY-MM-DD, batas akhir inklusif, >= date_from |
| status | string | AVAILABLE atau RETURNED pada publik; ARCHIVED khusus admin |
| page | integer | default 1, 1–1.000.000 |
| limit | integer | default 12, 1–100 |

Perilaku query:

- Keyword cocok secara case-insensitive dan partial pada name, description, atau tag. Perlakukan `%` dan `_` sebagai karakter literal, bukan wildcard yang diberikan pengguna. Gunakan parameterized SQL; query dibangun dengan kondisi opsional.
- Jika keyword dan kategori diberikan, gabungkan dengan AND; filter lain juga AND. Tanpa keyword/kategori, tetap dapat memakai filter atau langsung seluruh katalog nonarsip. Tidak wajib ingat lantai/tanggal.
- Urutan tanpa keyword: `found_at DESC`, `created_at DESC`, `id ASC` sebagai tie-break. Dengan keyword: prioritas exact nama, prefix nama, substring nama, substring deskripsi, lalu tag, kemudian urutan yang sama.
- Nilai numerik/tanggal/status invalid, parameter dikenal yang duplikat, atau rentang tanggal terbalik: 400. Parameter tidak dikenal diabaikan. Field string filter kosong diperlakukan sebagai tidak ada; frontend sebaiknya tidak mengirim filter kosong.
- Halaman di luar hasil tetap 200 dengan data kosong dan total yang sesuai, bukan 404. Frontend reset page ke 1 saat filter berubah.

Contoh request:

```http
GET /api/items
GET /api/items?keyword=tumbler
GET /api/items?category=Botol%20minum
GET /api/items/search?keyword=tum&category=Botol%20minum&floor=7
GET /api/items?location=Koridor&date_from=2026-12-01&date_to=2026-12-06&status=AVAILABLE&page=1&limit=12
```

Contoh 200 OK (hasil dummy):

```json
{
  "data": [
    {
      "id": "4a80af55-553b-4485-a1bd-7ea2d5da521b",
      "name": "Tumbler hitam",
      "category": "Botol minum",
      "description": "Botol minum hitam",
      "found_location": "Koridor Tower 2",
      "floor": 7,
      "found_at": "2026-12-01",
      "status": "AVAILABLE",
      "image_url": "/uploads/items/3f4a7da2-9006-4ce3-972d-b2c71b56a0cf.webp"
    }
  ],
  "pagination": {"page":1,"limit":12,"total":1,"total_pages":1}
}
```

Jika kosong: `{"data":[],"pagination":{"page":1,"limit":12,"total":0,"total_pages":0}}`.

`GET /api/admin/items` menerima parameter yang sama, wajib Bearer admin, tanpa filter status mencakup arsip; `status=ARCHIVED` valid. Barang arsip dapat dilihat melalui daftar admin tetapi tidak dapat diedit (409); detail publik tidak digunakan untuk arsip. Dashboard menghitung total/available/returned dari `pagination.total` pada daftar admin dengan filter yang sesuai.

`GET /api/categories` mengembalikan `{"data":["Botol minum","Elektronik"]}` berupa nama kategori unik terurut alfabetis. Mode API menggunakan kategori dari endpoint ini; mode mock menggunakan data dummy. Kategori dibuat otomatis saat upload dan dideduplikasi tanpa membedakan kapitalisasi.

## 6. Detail barang — aktual

`GET /api/items/:id`, misalnya `/api/items/4a80af55-553b-4485-a1bd-7ea2d5da521b`.

200: objek `PublicItem` langsung (bukan `{data: ...}`). 404 bila ID tidak valid atau tidak ditemukan. 404 juga untuk barang ARCHIVED.

## 7. Tambah barang dan foto — aktual

`POST /api/items` dengan header `Authorization: Bearer <JWT>` dan `multipart/form-data`.

| Field | Wajib | Tipe multipart dan aturan |
|---|---|---|
| name | Ya | Text, trim, maks. 120 |
| category | Ya | Text nama kategori, maks. 80 |
| found_location | Ya | Text, maks. 160 |
| found_at | Ya | Text, tanggal valid YYYY-MM-DD |
| floor | Ya | Text "1" sampai "11"; kosong/absen ditolak |
| description | Tidak | Text maks. 1000; kosong/absen menjadi "" |
| photo | Ya | Tepat satu file JPEG, PNG, WebP; <=5 MiB dan <=40 MP |

Nama field case-sensitive; gunakan `description`, bukan `Description` atau `notes`. Field tidak dikenal ditolak 400. Jangan kirim `id`, `image_url`, `status` atau `created_by` saat create. Data historis hasil import CSV tetap boleh tanpa lantai atau foto; respons menggunakan floor null / image_url string kosong. Backend menghasilkan UUID, path foto, status AVAILABLE, serta identitas admin. Multer membatasi enam field text dan satu file. File yang isi sebenarnya rusak/format tidak valid ditolak. Response 201 berisi `PublicItem` langsung dan header `Location: /api/items/<id>`. Status lain lihat bagian error.

```ts
const data = new FormData();
data.set('name', 'Tumbler hitam');
data.set('category', 'Botol minum');
data.set('found_location', 'Koridor Tower 2');
data.set('found_at', '2026-12-01');
data.set('floor', '7');
data.set('description', 'Botol minum hitam');
data.set('photo', file); // File dari input browser
const response = await fetch(`${apiBase}/api/items`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` },
  body: data
});
const result = await response.json();
if (!response.ok) throw new Error(result.error);
const photoSrc = new URL(result.image_url, apiBase).href;
```

Jika form tambah memiliki field status, jangan kirim pada POST; tampilkan default AVAILABLE dan gunakan PATCH untuk perubahan.

## 8. Edit dan arsip — patch v1.1

`PATCH /api/items/:id`: admin Bearer, multipart/form-data, hanya field yang berubah. Boleh mengirim `name`, `category`, `found_location`, `found_at`, `floor`, `description`, `status` (AVAILABLE/RETURNED), dan `photo` opsional. Validasi sama dengan create; omitted = tidak berubah; floor jika dikirim wajib 1–11, kosong description = string kosong. Barang lama dengan floor null boleh tetap null jika field tidak dikirim. Field wajib tidak boleh dikosongkan ketika dikirim. Photo tidak dikirim = foto lama tetap. Jika ada foto baru, gunakan aturan upload yang sama dan update path secara konsisten. Minimal satu field valid, tolak field yang tidak didukung; parser PATCH mendukung tujuh field text dan satu foto. Foto lama dipertahankan karena URL publik bisa masih tersimpan di cache. Archive melalui DELETE, bukan PATCH status. 200 berisi `PublicItem` terbaru; 400 input invalid, 404 ID tidak ada, 409 barang arsip tidak dapat diedit, 413/415 error file.

Contoh perubahan status:

```ts
const data = new FormData();
data.set('status', 'RETURNED');
await fetch(`${apiBase}/api/items/${id}`, {
  method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: data
});
```

`DELETE /api/items/:id`: admin Bearer; tanpa body; soft archive menjadi ARCHIVED. Tidak menghapus baris atau foto secara permanen. 200 mengembalikan objek barang dengan status ARCHIVED. Pengulangan untuk ID yang sudah diarsipkan tetap 200 (idempoten); 404 jika ID tidak valid atau tidak ditemukan. Pemulihan arsip di luar MVP kecuali disepakati tim.

## 9. Penyajian foto dan error

`GET /uploads/items/<uuid-foto>.webp` — publik, 200 `image/webp`, 404 bila nama/path tidak valid atau file tidak ada. URL relatif diselesaikan terhadap origin backend (`new URL(item.image_url, apiBase).href`). Bukan origin React. File memakai cache immutable 1 hari; foto pengganti harus punya UUID baru. Bukti klaim/pickup bukan bagian endpoint publik ini.

Bentuk error aktual: `{"error":"Barang tidak ditemukan."}`. UI tampilkan pesan dan gunakan HTTP status untuk menentukan aksi.

| HTTP | Makna |
|---|---|
| 400 | Input/field/JSON tidak valid; query invalid |
| 401 | Login diperlukan atau token invalid/kedaluwarsa |
| 403 | Role/subjek tidak memenuhi akses admin |
| 404 | Resource tidak ditemukan atau ID/path invalid |
| 409 | Konflik edit arsip atau transisi status |
| 413 | Foto >5 MiB atau JSON terlalu besar |
| 415 | Jenis request atau format/isi gambar tidak didukung |
| 429 | Rate limit login |
| 500 | Kesalahan internal (tidak membocorkan detail SQL/secret) |

## 10. Integrasi dan acceptance criteria

| Skenario | Ekspektasi | PIC |
|---|---|---|
| Login benar/salah | 200 token / 401 | Mahrinza, Senna |
| Upload valid | 201, status AVAILABLE, foto dapat dibuka | Mahrinza, Senna, Rizki |
| Upload tanpa token, >5 MiB, gambar palsu | 401 / 413 / 415 | Mahrinza |
| Detail ID valid/invalid | 200 / 404 | Mahrinza, Senna |
| List tanpa filter | Semua barang nonarsip, pagination | Mahrinza, Rizki, Nazwa |
| Keyword `TUM` dan `tum` | Hasil cocok sama, partial name/description | Rizki, Nazwa |
| Kategori saja, keyword saja, kombinasi | Hasil sesuai kondisi AND | Rizki, Nazwa |
| Filter lantai/tanggal/status, tanggal terbalik | Hasil sesuai filter; invalid 400 | Rizki, Mahrinza, Nazwa |
| Tidak ada hasil / page di luar hasil | 200 data kosong, UI empty state | Nazwa |
| Edit metadata tanpa foto | Foto lama tetap; DB berubah | Mahrinza, Rizki, Senna |
| Edit dengan foto | URL baru valid dan DB konsisten | Mahrinza, Rizki, Senna |
| Arsip | Tidak muncul di publik; admin masih melihat | Mahrinza, Rizki, Senna |
| Restart server | Barang dan foto tetap tersedia | Mahrinza, Rizki |

Koleksi Postman baseline mencakup login, upload, detail, dan foto. Jalankan npm test dan uji CRUD serta integrasi UI sebelum merge; tabel ini merupakan acceptance criteria, bukan laporan kelulusan.

## 11. Keputusan yang harus disepakati tim

- Rizki: schema, canonical category, enum status, FK user, query/filter, aturan foto dan archived rows.
- Nazwa: bentuk list/pagination, nama query params, empty/loading/error state dan route publik.
- Senna: field multipart, default status, form edit, login/token, admin list dan foto relatif.
- Mahrinza: review kompatibilitas source, route order, validasi dan dokumentasi; update versi kontrak saat ada perubahan.

Kontrak mempertahankan response baseline dan mendokumentasikan penyesuaian validasi upload, edit parsial, serta endpoint yang telah ditambahkan oleh tim. Sumber: TRACKER FP PEMWEB.xlsx (Tracker, 6 Desember); PDF konsep; HANDOVER.md; `backend/src/app.ts`, `auth.ts`, `item.ts`, `photo.ts`, `store.ts`, `db/schema.sql`, koleksi Postman dan README baseline.
