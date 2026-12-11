# FindIt · Backend upload foto

Modul ini menangani alur admin menambahkan barang temuan di Tower 2 ITS. Express dan Multer menerima foto dari form React, Sharp memeriksa serta menyiapkan gambar katalog, lalu database menyimpan data barang beserta lokasi fotonya. Mahasiswa bisa membuka detail barang dan foto tanpa login.

## Menjalankan di laptop

Gunakan Node.js 22.12 atau lebih baru. Ekstrak ZIP, buka terminal di folder yang berisi `package.json`, lalu jalankan perintah berikut.

```sh
npm ci
npm run setup
npm run dev
```

Simpan username dan password yang dicetak saat setup. Setup menyimpan hash password dan kunci token di `.env`. Server berjalan di `http://localhost:3000`. Untuk demo lokal, PGlite menjalankan PostgreSQL dalam proses Node dan menyimpan datanya di `data/postgres/`. Gunakan satu proses server untuk direktori ini. Foto katalog tersimpan di `uploads/items/`. Data dan foto tetap ada setelah server dimatikan.

Jika password demo terbagikan, hentikan server dengan Ctrl+C dan jalankan `npm run setup -- --rotate`. Simpan password baru, perbarui nilai lokal di Postman, lalu jalankan `npm run dev` dan login ulang. Perintah ini memperbarui hash password dan kunci token di `.env`.

## Demo dengan Postman

1. Di Postman Desktop, impor `FindIt.postman_collection.json` dari folder ini. Pada tab **Variables** collection, isi nilai lokal `password` dengan password dari setup.
2. Kirim request **1 · Login admin**. Collection menyimpan token dari respons untuk request berikutnya.
3. Buka **2 · Tambah barang dan foto**. Di **Body → form-data**, pilih foto di field `photo`. Kirim request. Respons `201 Created` berisi `id`, data barang, dan `image_url`.
4. Kirim **3 · Lihat detail barang**, lalu **4 · Buka foto katalog**. Keduanya menggunakan data dari langkah 3. Untuk membuka gambar di browser, gabungkan alamat backend dan `image_url`.

## Kontrak untuk Senna

| Request | Akses | Hasil |
| --- | --- | --- |
| `POST /api/auth/login` | Kirim JSON berisi `username` dan `password` | `200` dengan `access_token`, berlaku 1 jam |
| `POST /api/items` | Header `Authorization: Bearer <access_token>` | `201` dengan data barang dan `image_url` |
| `GET /api/items/:id` | Publik | `200` dengan detail barang |
| `GET /uploads/items/<uuid>.webp` | Publik | Foto WebP katalog |

Kirim data barang menggunakan `FormData`. Browser akan membuat header `Content-Type` beserta batas antarbagian secara otomatis.

| Field | Wajib | Isi |
| --- | --- | --- |
| `photo` | Ya | Satu file JPG/JPEG, PNG, atau WebP. Maksimal 5 MiB (5.242.880 byte) dan 40 megapiksel. |
| `name` | Ya | Nama barang, maksimal 120 karakter. |
| `category` | Ya | Nama kategori, misalnya `Botol minum`. Maksimal 80 karakter. |
| `found_location` | Ya | Lokasi ditemukan, misalnya `Koridor Tower 2`. Maksimal 160 karakter. |
| `found_at` | Ya | Tanggal ditemukan dalam format `YYYY-MM-DD`. |
| `floor` | Wajib | Bilangan bulat dari 1 sampai 11. |
| `description` | Opsional | Deskripsi yang boleh dilihat publik, maksimal 1.000 karakter. |

Contoh untuk form React yang sudah memakai nama-nama field di atas. Panggil fungsi ini dari handler submit setelah admin login.

```ts
async function kirimBarang(form: HTMLFormElement, token: string) {
  const api = 'http://localhost:3000'
  const res = await fetch(api + '/api/items', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
    body: new FormData(form)
  })
  const item = await res.json()
  if (!res.ok) throw new Error(item.error)
  return { ...item, fotoUntukDitampilkan: new URL(item.image_url, api).href }
}
```

Secara default backend mengizinkan origin React `http://localhost:5173`. Sesuaikan `FRONTEND_ORIGIN` di `.env` jika origin yang dipakai Senna berbeda, lalu mulai ulang backend. Frontend meminta token saat pengguna login. Password admin dan `TOKEN_SECRET` hanya disiapkan di sisi server/pengelola.

Pesan kesalahan berbentuk `{"error":"..."}`. Status `400` menandai form tidak lengkap, `401` meminta login ulang, `403` menandai akses khusus admin, `413` menandai ukuran file melebihi batas, dan `415` menandai gambar atau jenis request tidak didukung. Status `404` berarti barang/foto tidak ditemukan.

## Integrasi database untuk Rifki

Isi `DATABASE_URL` di `.env` untuk menggunakan server PostgreSQL tim. Bila diset, semua operasi baru menggunakan database itu. Data demo PGlite tetap berada di folder lokalnya.

- `db/schema.sql` mendefinisikan skema contoh bernama `findit_upload`. Pada startup, akun database memerlukan izin membuat skema dan tabel contoh. Kategori, barang, dan referensi fotonya ditulis dalam satu perintah SQL.
- `src/store.ts` menghubungkan form dengan tabel `categories`, `items`, dan `item_images`. Kolom `item_images.item_id` menghubungkan foto dengan barang. Kolom `item_images.image_url` berisi path relatif seperti `/uploads/items/<uuid>.webp`. Sesuaikan pemetaan di sini jika database tim sudah mempunyai tabel sendiri.
- `src/auth.ts` menyediakan satu akun admin untuk demo mandiri. Ketika autentikasi tim tersedia, gunakan middleware role admin tim pada route upload dan sesuaikan `created_by` dengan ID pengguna tim.
- `src/photo.ts` memeriksa isi gambar, menyesuaikan orientasi, mengecilkan sisi terpanjang hingga 2.048 piksel jika diperlukan, dan menyimpan WebP baru dengan nama UUID. Metadata EXIF terhapus saat konversi. Endpoint ini hanya untuk foto barang yang layak tampil di katalog. Bukti kepemilikan dan foto serah terima memerlukan penyimpanan privat tersendiri.

Pada server tim, tetapkan `UPLOAD_DIR` ke direktori persisten agar foto tetap tersedia setelah redeploy. Cadangkan direktori tersebut bersama database. Saat koneksi database putus di tengah penulisan, backend memeriksa apakah barang sudah tersimpan sebelum menghapus foto. Jika database juga tidak bisa dihubungi untuk pemeriksaan itu, foto dipertahankan dan dapat dicocokkan kembali dengan referensi database setelah koneksi pulih.

## Verifikasi

```sh
npm test
```

Tes membuat penyimpanan sementara dan mencakup login, upload melalui HTTP, format asli, batas byte, kesalahan form, akses ke foto, pembersihan setelah penulisan database gagal, dan persistensi setelah koneksi dibuka kembali. Tes simulasi kegagalan database sengaja memicu respons 500. Untuk menguji dengan server PostgreSQL, arahkan `TEST_DATABASE_URL` ke database pengujian kosong khusus tes. Untuk menjalankan hasil kompilasi, gunakan `npm run build` lalu `npm start`.

### Edit dan arsip (v1.1)

Admin Bearer: `PATCH /api/items/:id` menggunakan multipart/form-data, hanya field yang berubah (`status` AVAILABLE/RETURNED, `description` boleh kosong, `photo` opsional). `floor` wajib 1–11 jika dikirim. `DELETE /api/items/:id` mengarsipkan tanpa menghapus foto. Impor CSV historis tetap boleh tanpa lantai/foto. Lihat `../docs/API_CONTRACT.md`.
