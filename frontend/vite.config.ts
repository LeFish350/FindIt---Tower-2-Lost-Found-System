// =====================================================================
// vite.config.ts
// Pengaturan Vite (alat yang menjalankan aplikasi React saat development).
// Port 5173 SAMA dengan FRONTEND_ORIGIN default di backend Mahrinza,
// jadi browser diizinkan memanggil API di http://localhost:3000 (CORS).
// strictPort: kalau 5173 sedang dipakai, Vite berhenti (tidak pindah port diam-diam),
// karena port lain akan ditolak oleh backend.
// =====================================================================
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
