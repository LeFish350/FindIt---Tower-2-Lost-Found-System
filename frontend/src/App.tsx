// =====================================================================
// App.tsx   (peta halaman / routing, memakai react-router-dom)
// Tambahkan halaman baru dengan menulis <Route path="..." element={...} />.
//   Nazwa : halaman publik  (/, /items)
//   Senna : halaman detail & admin (/items/:id, /admin/...)
// =====================================================================
import { Route, Routes } from "react-router-dom";
import Catalog from "./pages/Catalog";
import Home from "./pages/Home";
import "./styles/public.css";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/items" element={<Catalog />} />
    </Routes>
  );
}