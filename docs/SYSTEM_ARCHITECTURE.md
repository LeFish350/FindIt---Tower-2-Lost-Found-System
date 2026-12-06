# FindIt — System Architecture

**Deliverable:** System Architecture · 6 Desember 2026  
**PIC:** Mahrinza — Tech Lead & Backend Lead · Pendukung: Rizki  
**Status:** Draft v1.0, siap review dan kesepakatan tim

## 1. Tujuan dan ruang lingkup

FindIt mempermudah mahasiswa dan pengelola Tower 2 ITS menemukan barang tanpa menelusuri lebih dari 1.000 baris spreadsheet. Pengguna dapat mencari berdasarkan keyword dan/atau kategori, bahkan tanpa mengisi keduanya. Lokasi, tanggal, lantai, dan status menjadi filter opsional. Katalog dan detail publik tidak memerlukan login.

Prioritas mengikuti sheet **Project Overview** pada tracker terbaru, bukan seluruh fitur dalam PDF konsep awal.

| Cakupan | Fitur |
|---|---|
| MVP wajib | Homepage, katalog, Smart Search, filter, detail, admin dashboard, CRUD barang (arsip), integrasi database |
| Tambahan | Admin login (sudah ada versi demo), import spreadsheet, Report Lost, Claim Item |
| Pengembangan | Notifikasi perubahan klaim |

Meskipun halaman login ditandai tambahan di tracker, akses tulis admin tetap harus dilindungi. Autentikasi demo yang sudah berjalan dipertahankan untuk MVP; autentikasi akun database dapat ditingkatkan kemudian sesuai kesepakatan. Tidak ada klaim, laporan atau import yang dianggap sudah tersedia.

## 2. Arsitektur sistem

Model client-server tiga lapis: presentation (React), application (Express), persistence (PostgreSQL dan filesystem). Satu frontend React dengan route publik dan admin; satu API backend modular, bukan microservices. Backend menjadi satu-satunya pihak yang mengakses database dan menulis foto.

```mermaid
flowchart TD
    U[Mahasiswa / pengunjung] --> F[React Public UI]
    A[Pengelola] --> G[React Admin UI]
    F -->|HTTP JSON / GET foto| B[Express REST API]
    G -->|HTTP JSON atau multipart + JWT| B
    B --> C[Auth dan validasi]
    C --> S[ItemStore / SQL adapter]
    C --> P[Multer dan Sharp]
    P --> FS[Filesystem foto katalog]
    P --> S
    S --> DB[(PostgreSQL tim atau PGlite lokal)]
    B -->|GET foto publik| FS
```

| Lapisan | Teknologi | Alasan dan status |
|---|---|---|
| Frontend | HTML, CSS, JavaScript, TypeScript, React, React Hooks | Rancangan tim; komponen reusable, state dan UI responsif. Source belum diterima. |
| Routing frontend | React Router (usulan) | Route publik dan admin dalam satu aplikasi. |
| Runtime | Node.js >=22.12, ESM | Sesuai package.json baseline. |
| Backend | Express 5.3.0, TypeScript 5.9.3 strict | API HTTP, middleware dan validasi input. |
| Upload | Multer 2.5.0, Sharp 0.35.6 | Memproses foto aman menjadi WebP. |
| Auth | jose 6.3.0, scrypt, express-rate-limit | JWT admin, hash password, pembatasan login. |
| Database | PostgreSQL via pg 8.23.1 | Target DB tim; driver sudah ada. MySQL tidak didukung baseline. |
| DB lokal | PGlite 0.6.1 | PostgreSQL embedded, demo/test tanpa server DB. |
| Kolaborasi dan tes | Git/GitHub, Postman, node:test | Lockfile, PR dan tes integrasi HTTP. |

Versi di atas berasal dari lockfile baseline. Jangan mengganti dependensi tanpa kebutuhan teknis dan uji regresi.

## 3. Struktur folder

Struktur aktual repository setelah import:

```text
FindIt/
├── backend/
│   ├── src/
│   │   ├── server.ts       # startup, shutdown, koneksi store
│   │   ├── app.ts          # routes, CORS, error handler
│   │   ├── auth.ts         # login dan requireAdmin
│   │   ├── item.ts         # tipe dan validasi barang
│   │   ├── photo.ts        # Multer, Sharp, storage
│   │   └── store.ts        # query serta adapter PostgreSQL/PGlite
│   ├── db/schema.sql       # schema sementara findit_upload
│   ├── scripts/setup.mjs   # membuat/merotasi kredensial demo
│   ├── test/upload.test.mjs
│   ├── FindIt.postman_collection.json
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   └── README.md
├── frontend/README.md     # placeholder, bukan aplikasi React
├── docs/
│   ├── SYSTEM_ARCHITECTURE.md
│   └── API_CONTRACT.md
├── .gitignore
└── README.md
```

Struktur frontend yang diusulkan untuk disepakati Nazwa dan Senna sebelum setup (belum dibuat):

```text
frontend/
├── src/
│   ├── components/        # Navbar, SearchBar, FilterPanel, ItemCard, form
│   ├── pages/
│   │   ├── public/        # Homepage, katalog, detail
│   │   └── admin/         # Login, dashboard, manage items, form
│   ├── services/         # API client bersama
│   ├── types/            # tipe API mengikuti kontrak
│   ├── hooks/            # state dan pengambilan data reusable
│   ├── styles/
│   ├── App.tsx
│   └── main.tsx
└── package.json
```

Pertahankan backend modular yang ada. Jika kompleksitas meningkat, pecah route/controller/service secara bertahap, tidak perlu refactor besar sekarang. Rizki dapat menambah migration dan query pada `backend/db/` dan `backend/src/store.ts` melalui PR.

## 4. Komunikasi dan alur data

### 4.1 Katalog dan Smart Search (rencana)

1. Nazwa menyiapkan homepage dan katalog. React mengirim `GET /api/items` dengan query opsional; `GET /api/items/search` menjadi alias dengan perilaku sama.
2. Express memvalidasi query dan meneruskannya ke query parameterized milik Rizki.
3. Database mencari nama/deskripsi tanpa membedakan kapital dan mendukung sebagian kata; filter digabungkan dengan AND. Tidak ada keyword/filter berarti tampilkan semua barang nonarsip dengan pagination.
4. Backend mengembalikan JSON daftar `PublicItem` dan informasi pagination.
5. Frontend menampilkan loading, hasil, empty/error state. `image_url` relatif diselesaikan terhadap origin backend.
6. Senna membuka detail via `GET /api/items/:id` (sudah tersedia, perlu aturan arsip saat fitur arsip ditambahkan).

### 4.2 Login dan tambah barang (tersedia)

```mermaid
sequenceDiagram
    participant UI as React / Postman
    participant API as Express
    participant IMG as Multer / Sharp / filesystem
    participant DB as ItemStore / SQL
    UI->>API: POST /api/auth/login (JSON)
    API-->>UI: 200 access_token (1 jam)
    UI->>API: POST /api/items (Bearer + multipart)
    API->>API: requireAdmin dan validasi field
    API->>IMG: Validasi, resize, encode WebP, simpan
    IMG-->>API: image_url relatif
    API->>DB: Simpan kategori, barang, referensi foto
    DB-->>API: PublicItem
    API-->>UI: 201 Created + Location
    UI->>API: GET /uploads/items/{uuid}.webp
    API-->>UI: 200 image/webp
```

Foto JPG/PNG/WebP maksimal 5 MiB dan 40 MP. Sharp mengoreksi orientasi, membatasi sisi terpanjang 2048 px, menghapus metadata dan menghasilkan WebP kualitas 85. File disimpan via staging dan rename dengan UUID terpisah dari ID barang. DB menyimpan URL relatif. Jika query tulis gagal, backend memeriksa apakah barang telah tersimpan sebelum menghapus file; bila pengecekan gagal juga, file dipertahankan untuk rekonsiliasi.

### 4.3 Edit dan arsip (rencana)

Admin menggunakan form yang sama, mengirim PATCH berisi field berubah dan foto baru jika dipilih. Backend validasi role/input, simpan perubahan dan referensi foto secara konsisten; hapus file lama hanya setelah keberhasilan commit terverifikasi. DELETE adalah soft archive (status ARCHIVED), bukan hard delete. Katalog/detail publik tidak menampilkan arsip setelah aturan ini diimplementasikan. Admin dapat membaca daftar arsip melalui endpoint khusus admin. Bukti klaim/pengambilan kelak wajib memiliki penyimpanan privat.

## 5. Database dan pembagian batas modul

Skema aktual: `findit_upload.categories` (integer identity, nama unik), `items` (UUID, FK kategori, metadata, status, created_by teks), `item_images` (item_id PK/FK, image_url unik). Relasi kategori 1:N barang; barang maksimal satu foto. Insert menggunakan satu statement SQL untuk tiga tabel.

```mermaid
erDiagram
    CATEGORIES ||--o{ ITEMS : categorizes
    ITEMS ||--o| ITEM_IMAGES : has
```

Rizki memiliki tugas Database Design pada 6 Desember. Diagram ini adalah snapshot baseline, bukan pengganti ERD final Rizki. Sepakati nama tabel, tipe ID, kategori, constraint status, nullable, audit, dan FK pengguna sebelum mengubah adapter. Tabel pengguna, klaim dan laporan belum ada; status klaim harus dipisah dari status barang. API mengembalikan nama kategori (string) dan URL relatif walaupun DB menggunakan FK.

PGlite default (`backend/data/postgres`) untuk development lokal. `DATABASE_URL` mengaktifkan PostgreSQL tim; tidak otomatis memigrasikan data lokal atau menyelesaikan perbedaan skema. Bootstrap saat ini memerlukan izin membuat schema/tabel. Database dan `UPLOAD_DIR` harus persisten dan dicadangkan bersama. Jangan memasukkan file DB/foto asli ke Git.

## 6. Konfigurasi dan keamanan

| Variabel | Peran |
|---|---|
| PORT | 3000 default |
| FRONTEND_ORIGIN | http://localhost:5173 default; sesuaikan origin sebenarnya |
| ADMIN_USERNAME / ADMIN_PASSWORD_HASH / TOKEN_SECRET | Dibuat setup, server-side saja |
| DATABASE_URL | Opsional, koneksi PostgreSQL tim |
| DATA_DIR / UPLOAD_DIR | Direktori lokal persisten, default data/postgres dan uploads |
| TEST_DATABASE_URL | Opsional, DB tes khusus; jangan pakai DB produksi |

- Semua perubahan barang memerlukan JWT admin, termasuk edit dan arsip ketika dibuat. UI protected route bukan pengganti pemeriksaan backend.
- Login demo menggunakan scrypt dan JWT HS256 1 jam; rate limit 15 percobaan gagal/15 menit. Rotasi kredensial bila pernah terbagi; jangan commit token, password atau `.env`.
- Validasi server wajib; parameter SQL harus di-bind. CORS mengizinkan origin frontend yang ditetapkan, bukan mekanisme autentikasi.
- Hanya gambar katalog yang publik. File staging, data personal, bukti klaim dan serah terima tidak boleh dipublikasikan. Untuk deployment gunakan HTTPS dan storage persisten. Gunakan foto dummy untuk pengujian.

## 7. Pemilik modul dan workflow integrasi

| PIC | Area | Batas kerja |
|---|---|---|
| Mahrinza | Backend, architecture, API | Routing, validasi, auth, upload, integrasi, review |
| Rizki | Database & backend | Schema/migration, query CRUD/search/filter/pagination, adapter bersama Mahrinza |
| Nazwa | Public frontend | Layout, home, katalog, search/filter, API client dan user flow |
| Senna | Detail & admin UI | Card/detail, komponen, dashboard, form, dokumentasi dan skenario tes |

Gunakan branch fitur dan PR. Perubahan kontrak disepakati oleh pemilik backend, database dan frontend, serta dicatat di API_CONTRACT.md. Frontend menggunakan mock data sesuai kontrak bila endpoint belum ada. Tidak perlu menunggu seluruh fitur selesai untuk mulai integrasi.

| Tanggal tracker | Target koordinasi |
|---|---|
| 6 Des | Review arsitektur/kontrak, database design, wireframe |
| 7 Des | Verifikasi backend setup; database dan frontend setup |
| 8 Des | List/detail, search/filter, katalog/detail dan mulai integrasi |
| 9 Des | CRUD/arsip, integrasi database, admin/form dan frontend-backend |
| 10–11 Des | Auth, integration testing, bug fixing, final testing/submission |

## 8. Review gate (6 Desember)

- [ ] Semua anggota menyetujui struktur repo, pembagian modul dan stack.
- [ ] Rizki mencocokkan schema final dan adapter dengan kontrak publik.
- [ ] Nazwa dan Senna mencocokkan field, endpoint dan parameter terhadap wireframe.
- [ ] Tim menyepakati status, pagination, auth write, visibilitas arsip dan penggunaan foto.
- [ ] Catat perubahan yang disepakati di dokumen ini dan API_CONTRACT.md sebelum implementasi.

Draft ini memenuhi penyusunan dokumen arsitektur, tetapi checklist kesepakatan belum diklaim selesai.

## Referensi internal

TRACKER FP PEMWEB.xlsx (Project Overview, Team Division, Tracker); FindIt_Dokumen_Konsep_dan_Rancangan_Sistem.pdf (rancangan produk); HANDOVER.md (riwayat); `backend/src/`, `backend/db/schema.sql`, `backend/package-lock.json`, `backend/README.md` (kondisi aktual).
