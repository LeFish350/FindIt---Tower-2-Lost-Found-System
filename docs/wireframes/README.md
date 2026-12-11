# FindIt — Wireframe UI/UX (Retro UI Sync)

**Deliverable:** Wireframe halaman detail barang, dashboard admin, dan pengelolaan barang  
**PIC:** Senna & Wawa — Frontend Developer  
**Versi:** v1.1 (Diselaraskan dengan Retro UI & Ruang Lingkup MVP)

Wireframe ini adalah acuan implementasi komponen React setelah PR `style/retro-ui` di-merge ke `main`.

## Cara Membuka

Buka `docs/wireframes/index.html` langsung di browser (statis, tanpa build). Tombol **Sembunyikan anotasi** di kanan atas menyembunyikan label sumber data/API saat presentasi.

## Daftar Layar

| File | Layar | Rute React Target |
|---|---|---|
| `index.html` | Ikhtisar, legenda anotasi, kesepakatan MVP | — |
| `item-detail.html` | Detail barang publik (foto 1:1, tanpa login umum) | `/items/:id` |
| `admin-dashboard.html` | Dashboard admin (4 kartu statistik & barang terbaru) | `/admin` |
| `admin-items.html` | Tabel kelola barang (cari, filter, edit, arsip) | `/admin/items` |
| `admin-item-form.html` | Form tambah + varian mode edit (preview 1:1) | `/admin/items/new`, `/admin/items/:id/edit` |

## Penyesuaian Tim untuk Implementasi React

1. **Styling Retro UI:** Mengikuti palet krem hangat, border hitam tegas, dan hard shadow dari `frontend/src/styles/public.css`.
2. **Aturan Field Tambah Barang:** Seluruh field wajib diisi (foto, nama, kategori, lokasi, lantai 1–11, tanggal) kecuali `description`.
3. **Rasio Foto 1:1:** Preview kartu katalog pada form dan gambar halaman detail memakai rasio `1:1` (`ItemThumbnail`).
4. **Fokus 3 Status MVP:** Hanya menampilkan status **Tersedia (`AVAILABLE`)**, **Sudah Diambil (`RETURNED`)**, dan **Diarsipkan (`ARCHIVED`)**.
5. **Fitur Lanjutan (Post-MVP):** Klaim online, login user umum, dan activity log ditunda ke iterasi setelah MVP.
6. **Endpoint Edit Barang:** `PATCH /api/items/:id` sedang disiapkan oleh Mahrinza pada backend.