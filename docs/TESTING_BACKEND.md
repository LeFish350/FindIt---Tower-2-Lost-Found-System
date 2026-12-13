# FindIt v2 — Pengujian Backend dan Integrasi

Tanggal pengujian: 13–14 Desember 2026. Backend PR #15 (`e2f264d`) dan integrasi `dev/brief-compliance` (`e5df56e`). Backend Express + Prisma/PostgreSQL Neon; frontend real API (`VITE_USE_MOCK=false`). Node.js 24.16.0.

## Peringatan: database tes destruktif

`npm test` me-reset schema `findit_upload` pada `TEST_DATABASE_URL` dan menjalankan migrasi untuk tes. **Jangan pernah menggunakan database demo, development aktif atau produksi.** Buat branch/database disposable terpisah (contoh nama `findit_test`). Helper tes memerlukan `TEST_DATABASE_URL`, menolak nilai yang identik dengan `DATABASE_URL`, dan mensyaratkan nama database mengandung `test` secara default. Pengaman tersebut tidak menggantikan verifikasi manual target database. Jangan menonaktifkannya untuk demo.

Dari folder backend pada terminal khusus tes:

```powershell
npm ci
$secure = Read-Host 'Direct URL database disposable khusus tes' -AsSecureString
$env:TEST_DATABASE_URL = [System.Net.NetworkCredential]::new('', $secure).Password
Remove-Variable secure
npm test
Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
```

Pastikan database yang dimasukkan benar-benar terpisah sebelum menjalankan perintah. Tutup terminal tes setelah selesai. Jangan membagikan connection string maupun output yang mengandung kredensial. Tes dapat memunculkan error 500 yang disengaja untuk simulasi kegagalan transaksi/storage.

## Hasil pengujian otomatis

| Pemeriksaan | Hasil yang dilaporkan |
|---|---|
| `npm test` (backend) | 62 tests, 62 pass, 0 fail, 0 skipped |
| Backend build | PASS |
| Frontend build | PASS |
| npm audit backend dan frontend | 0 vulnerabilities pada saat pemeriksaan |

Perintah resmi pengujian menggunakan glob `test/*.test.mjs`. Menjalankan `node --test` tanpa pembatas file dapat menghitung helper sebagai tambahan; angka resmi yang digunakan adalah 62.

Cakupan: autentikasi, validasi input dan upload, penyimpanan/persistensi, filter/search/tag, sorting/pagination, create/edit, verifikasi approve/reject, klaim, archive, visibilitas publik, dashboard, impor historis, concurrency dan rollback transaksi. Tes concurrency memeriksa bahwa klaim simultan hanya menghasilkan satu keberhasilan dan bahwa approve/reject bersamaan tidak menimbulkan dua transisi sah.

## Pengujian manual terintegrasi

| Kelompok | Cakupan | Hasil |
|---|---|---|
| A | Beranda, katalog, search, filter/reset, sort, detail, empty | 10/10 PASS |
| B | Login valid/invalid, statistik, kategori, log, filter/pagination admin | 6/6 PASS |
| C | Create foto, visibilitas REPORTED, edit, approve, detail publik, klaim, archive | 9/9 PASS |
| D | REJECT, archive, visibilitas publik dan audit log | 5/5 PASS |
| E | Persistensi foto/edit, validasi klaim kosong, detail arsip, pagination, mobile, logout | 7/7 PASS |
| Total | Pemeriksaan manual | 37/37 PASS |

Total yang dilaporkan: 62 tes otomatis dan 37 pemeriksaan manual. Angka ini merupakan jumlah eksekusi skenario dalam dua kelompok, bukan 99 fitur unik ataupun bukti aplikasi bebas bug.

## Acceptance criteria utama

- Create mengembalikan 201 dan status REPORTED; belum terlihat publik. APPROVE menjadi AVAILABLE. REJECT menjadi REJECTED dan tetap internal.
- Klaim sah mengubah AVAILABLE menjadi RETURNED, menyimpan record klaim dan audit log dalam transaksi. Klaim ganda atau status ilegal ditolak 409; input wajib tidak valid ditolak 400.
- Archive hanya diperbolehkan dari RETURNED/REJECTED dan menyembunyikan barang dari publik tanpa hard delete. Detail barang internal/arsip mengembalikan 404 pada API publik.
- Route admin tanpa token ditolak 401. Login salah ditolak. Protected route mengarahkan pengguna ke login jika tidak memiliki sesi.
- Dashboard mencakup seluruh database meski daftar terpecah menjadi beberapa halaman. Pencarian dan sorting sesuai parameter, serta loading, empty dan error ditampilkan pada UI.

## Pemeriksaan sebelum demo

Gunakan database demo yang telah disiapkan dan storage foto pada laptop yang sama. Jalankan backend dan frontend dengan API nyata; uji beranda, katalog, login, dashboard serta buka satu foto. Untuk demonstrasi mutasi, gunakan data dummy tanpa identitas asli. Tidak perlu menjalankan reset database atau seed ulang. Jumlah item/status dapat berubah selama demo; dokumentasi ini sengaja tidak membekukan statistik yang berubah.

## Batasan hasil

Pengujian ini adalah hasil pada integrasi yang disebut di atas, bukan audit keamanan menyeluruh. Peringatan deprecation dari pg dan konfigurasi SSL muncul saat pengujian tetapi tidak menyebabkan kegagalan tes. Simulasi failure injection merupakan bagian dari tes. Lakukan smoke test bila mengubah konfigurasi, kode, database atau dependensi setelah pengujian ini.
