# Frontend FindIt

React + TypeScript + Vite + react-router-dom. Dikerjakan Nazwa (halaman publik) dan Senna (komponen, detail, admin).
Tipe data dan cara memanggil API mengikuti `docs/API_CONTRACT.md`.

## Menjalankan

Butuh Node.js 22.12 atau lebih baru.

```powershell
cd frontend
npm install
npm run dev
```

Buka http://localhost:5173 (pakai `localhost`, bukan `127.0.0.1`, karena CORS backend hanya mengizinkan `http://localhost:5173`).
Cek build: `npm run build`.

## Struktur

```text
src/
├── components/   komponen reusable (Navbar, SearchBar, ItemCard, ...)
├── pages/        halaman (Home sementara). Publik: Nazwa. Admin: Senna (pages/admin/)
├── services/     api.ts = pondasi komunikasi ke backend (ApiError, request, resolveImageUrl)
├── hooks/        custom hooks
├── types/        tipe data sesuai kontrak (PublicItem, Pagination, ItemQuery, ...)
├── styles/       global.css (warna tema bersama ada di :root)
├── App.tsx       daftar route
└── main.tsx      titik masuk
```

## Konfigurasi

Salin `.env.example` menjadi `.env` bila perlu. `VITE_API_URL` = alamat backend (default `http://localhost:3000`).
`VITE_USE_MOCK` hanya dipakai bila ada data contoh (belum ada di kerangka ini).

## Aturan kerja

Cabang fitur per orang (`feat/...`), buka pull request ke `main`. Jangan commit `node_modules`, `dist`, atau `.env`.
