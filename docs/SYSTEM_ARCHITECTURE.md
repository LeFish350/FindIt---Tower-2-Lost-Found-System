# FindIt — System Architecture v2

Dokumentasi implementasi integrasi per 14 Desember 2026. Acuan perilaku HTTP: [API Contract v2](API_CONTRACT_V2.md). Dokumen ini menggantikan rancangan arsitektur baseline 6 Desember.

## 1. Ruang lingkup

Mahasiswa mengakses beranda, katalog dan detail barang tanpa login. Petugas mengelola laporan, verifikasi, serah-terima, arsip, statistik dan histori aktivitas. Klaim dicatat oleh petugas saat barang diserahkan secara langsung. Pengajuan kehilangan mandiri, notifikasi, dan akun mahasiswa bukan bagian dari workflow v2 yang didemokan.

## 2. Arsitektur

Model client-server tiga lapis dalam satu repository, bukan microservices.

```mermaid
flowchart TD
    U[Mahasiswa] --> F[React Public UI]
    A[Petugas] --> G[React Admin UI]
    F -->|HTTP GET JSON| B[Express REST API port 3000]
    G -->|JSON atau multipart + JWT| B
    B --> V[Auth dan validasi]
    V --> S[Prisma store]
    S --> DB[(PostgreSQL Neon)]
    V --> P[Multer dan Sharp]
    P --> FS[Storage uploads/items WebP]
    P --> S
    F -->|GET foto| B
    B --> FS
```

| Lapisan | Teknologi / tanggung jawab |
|---|---|
| Presentation | React 19, TypeScript, React Router 7, Vite, Tailwind v3 + Retro UI |
| Application | Node.js, Express, REST API, validasi query dan form, JWT admin |
| Persistence | Prisma ORM 7.10.1, adapter PostgreSQL, PostgreSQL Neon |
| Media | Multer menerima multipart, Sharp menghasilkan WebP, filesystem persisten |
| Quality | node:test, Postman, pengujian UI, build, npm audit, PR review |

Frontend berjalan pada localhost:5173 dan backend localhost:3000 untuk demo lokal. Browser tidak mengakses PostgreSQL secara langsung. PGlite bukan fallback pada v2.

## 3. Modul dan struktur

- `backend/src/app.ts`: routing HTTP, validasi dan middleware; `auth.ts`: autentikasi admin; `item.ts` dan `query.ts`: validasi; `photo.ts`: media; `store.ts`/`store.prisma.ts`: persistence.
- `backend/prisma/schema.prisma` dan `prisma/migrations/`: model relasional dan migrasi; `scripts/seed-v2.ts`: data sintetis; `test/`: pengujian.
- `frontend/src/pages/`: halaman publik/admin; `components/`: komponen reusable; `services/`: HTTP, auth, katalog; `hooks/`: debounce; `types/`: kontrak data.

## 4. Alur data

### Katalog

React mengirim GET `/api/items` atau `/api/items/search` dengan query opsional. Keyword case-insensitive mencakup nama, deskripsi dan tag; kategori, lantai, lokasi, tanggal dan status merupakan filter terpisah. Filter digabung dengan AND. Default sorting mengikuti relevansi saat ada keyword; sorting eksplisit `newest`, `oldest`, `name_asc` mengatur urutan sebelum pagination dengan tie-breaker stabil. Backend hanya mengembalikan status publik. UI menangani loading, empty, error serta detail yang tidak tersedia.

### Login, upload dan perubahan status

```mermaid
sequenceDiagram
    participant UI as React Admin
    participant API as Express
    participant IMG as Multer / Sharp
    participant DB as PostgreSQL via Prisma
    UI->>API: POST /api/auth/login
    API-->>UI: JWT
    UI->>API: POST /api/items (Bearer + multipart)
    API->>IMG: Validasi dan konversi WebP
    IMG-->>API: URL relatif
    API->>DB: Transaction item REPORTED, tag, foto, log
    API-->>UI: 201 Created
    UI->>API: PATCH /api/items/:id/verify
    API->>DB: Transaction AVAILABLE atau REJECTED dan log
    UI->>API: POST /api/items/:id/claim (jika AVAILABLE)
    API->>DB: Transaction RETURNED, claim dan log
    API-->>UI: 200 OK
```

```mermaid
stateDiagram-v2
    [*] --> REPORTED
    REPORTED --> AVAILABLE: APPROVE
    REPORTED --> REJECTED: REJECT
    AVAILABLE --> RETURNED: Claim
    RETURNED --> ARCHIVED: Archive
    REJECTED --> ARCHIVED: Archive
```

Hanya AVAILABLE/RETURNED publik. PATCH metadata dibatasi pada REPORTED/AVAILABLE; tidak menerima status. Perubahan status bersyarat dan log dijaga atomik. Archive merupakan soft-delete. Dashboard menghitung seluruh record, bukan hanya halaman daftar saat ini.

## 5. Database

Schema `findit_upload` berisi tujuh tabel aplikasi. ERD konseptual berikut mengikuti model aktual; lihat schema dan SQL migration untuk constraint lengkap.

```mermaid
erDiagram
    CATEGORIES ||--o{ ITEMS : categorizes
    ITEMS ||--o| ITEM_IMAGES : has
    ITEMS ||--o{ ITEM_TAGS : labeled
    TAGS ||--o{ ITEM_TAGS : assigned
    ITEMS ||--o{ CLAIMS : claimed
    ACTIVITY_LOGS {
        bigint id PK
        string actor
        string action
        string entity_type
        uuid entity_id
        json detail
    }
```

`activity_logs.entity_id` mereferensikan entitas secara logis, tanpa foreign key langsung ke items. `item_tags` memakai primary key gabungan. Satu item memiliki maksimal satu foto dan maksimal satu claim APPROVED berdasarkan partial unique index. Status barang dibatasi CHECK constraint lima nilai. Admin demo bukan tabel pengguna: identitas admin dikelola pada konfigurasi server dengan hash scrypt dan JWT.

Migrasi `0_init` dan `1_workflow_statuses` diterapkan dengan Prisma. Data sintetis berasal dari `seed:v2`. Storage foto berada di luar database, sehingga database dan direktori upload harus dicadangkan bersama.

## 6. Keamanan dan batasan

- Mutasi dan route admin dilindungi oleh JWT. UI protected route tidak menggantikan validasi backend. Login memiliki rate limit.
- API publik tidak mengembalikan identitas pengambil atau laporan internal; ID nonpublik menghasilkan 404. Foto katalog tetap dapat diakses melalui URL file yang diketahui atau cache; jangan menyimpan bukti pribadi di storage publik.
- Foto divalidasi tipe/ukuran, diproses Sharp menjadi WebP dan disimpan dengan nama UUID. Cleanup file dilakukan setelah mempertimbangkan hasil commit database.
- `.env`, kredensial, JWT dan data pribadi tidak boleh masuk Git. Gunakan HTTPS dan storage persisten jika melakukan deployment.
- Pengujian otomatis memakai database terpisah yang di-reset; tidak boleh memakai database demo/produksi. Lihat [Testing](TESTING_BACKEND.md).

## 7. Kolaborasi dan verifikasi

Mahrinza: lead arsitektur/backend, fondasi database, integrasi dan review. Rifki: implementasi backend API transaksi/query. Nazwa: frontend publik dan service. Senna: admin/detail UI dan dokumentasi. Branch fitur direview melalui PR ke `dev/brief-compliance` sebelum integrasi ke main. Hasil tes yang dilaporkan berlaku pada integrasi v2 yang diperiksa, bukan jaminan atas perubahan selanjutnya.
