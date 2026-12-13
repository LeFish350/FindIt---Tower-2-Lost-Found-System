# FindIt — Frontend v2

React 19 + TypeScript + Vite + React Router 7, Tailwind CSS v3 serta CSS Retro UI. Nazwa mengembangkan antarmuka publik dan service layer; Senna mengembangkan detail dan admin UI. Kontrak aktif: [API Contract v2](../docs/API_CONTRACT_V2.md).

## Menjalankan

Gunakan Node.js yang kompatibel dengan dependensi (22.12+; integrasi diuji pada 24.16.0). Pastikan backend berjalan di port 3000 dan database development sudah dimigrasi. Dari folder `frontend`:

```powershell
npm ci
$env:VITE_API_URL = "http://localhost:3000"
$env:VITE_USE_MOCK = "false"
npm run dev -- --port 5173 --strictPort
```

Buka http://localhost:5173, bukan 127.0.0.1 jika CORS backend memakai origin localhost. Konfigurasi juga dapat diletakkan pada `.env` lokal. Restart Vite bila mengubah konfigurasi. `VITE_USE_MOCK=true` hanya untuk pengembangan UI dengan data contoh, bukan bukti integrasi database. Jangan memasukkan kredensial database atau JWT ke variabel VITE; nilainya dapat terekspos ke client.

Build: `npm run build`.

## Route

| Route | Halaman |
|---|---|
| `/` | Beranda |
| `/items` | Katalog, pencarian, filter, sorting |
| `/items/:id` | Detail barang publik |
| `/admin/login` | Login petugas |
| `/admin` | Dashboard admin |
| `/admin/items` | Kelola barang dan workflow |
| `/admin/items/new` | Tambah barang |
| `/admin/items/:id/edit` | Edit barang |

Route admin selain login menggunakan `ProtectedRoute`; API backend tetap melakukan autentikasi JWT. `authRequest()` menambahkan header Bearer dan menangani 401. Token sesi disimpan di localStorage dan dibersihkan saat logout atau sesi tidak sah.

## Struktur

```text
src/
  components/  Navbar, SearchBar, ItemCard, Modal, TagInput, ProtectedRoute
  pages/       Home, Catalog, ItemDetail, AdminLogin, AdminDashboard,
               AdminItems, AdminItemForm
  services/    api.ts, itemService.ts, authService.ts
  hooks/       useDebounce.ts
  types/       tipe data sesuai API v2
  data/        mock data untuk pengembangan UI
  styles/      global.css, public.css, admin.css
  App.tsx      routing
  main.tsx     entry point
```

Katalog memakai pencarian debounce, pembatalan request lama, sinkronisasi filter dengan query URL, serta kondisi loading, empty dan error. `itemService.ts` memisahkan komunikasi API dari komponen. URL foto relatif diselesaikan terhadap base URL backend. Status publik `AVAILABLE` ditampilkan sebagai Belum Diambil dan `RETURNED` sebagai Sudah Diambil.

Tailwind v3 memakai `preflight: false` agar reset global tidak mengganggu Retro UI. File global.css memuat layer components/utilities; styling lama tetap digunakan bersama utility class.

## Kolaborasi

Branch fitur → PR ke `dev/brief-compliance` → PR integrasi ke `main`. Gunakan lockfile, jangan commit `node_modules`, `dist`, `.env`, token atau password. Jalankan build dan uji alur dengan `VITE_USE_MOCK=false` sebelum review.
