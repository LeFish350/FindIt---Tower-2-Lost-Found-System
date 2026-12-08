// =====================================================================
// main.tsx   (titik masuk aplikasi)
// Membungkus <App /> dengan BrowserRouter (agar navigasi antar halaman
// berfungsi), lalu menampilkannya ke elemen #root di index.html.
// =====================================================================
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles/global.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
