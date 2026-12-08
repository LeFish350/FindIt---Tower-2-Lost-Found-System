// =====================================================================
// App.tsx   (peta halaman / routing, memakai react-router-dom)
// Tambahkan halaman baru dengan menulis <Route path="..." element={...} />.
//   Nazwa : halaman publik  (/items, /items/:id, ...)
//   Senna : halaman admin   (/admin/..., login, form)
// =====================================================================
import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  );
}
