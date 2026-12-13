// =====================================================================
// App.tsx   (peta halaman / routing, memakai react-router-dom)
//   Nazwa : halaman publik  (/, /items)
//   Senna : halaman detail & admin (/items/:id, /admin/...)
// =====================================================================
import { Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminDashboard from "./pages/AdminDashboard";
import AdminItemForm from "./pages/AdminItemForm";
import AdminItems from "./pages/AdminItems";
import AdminLogin from "./pages/AdminLogin";
import Catalog from "./pages/Catalog";
import Home from "./pages/Home";
import ItemDetail from "./pages/ItemDetail";
import "./styles/public.css";
import "./styles/admin.css";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/items" element={<Catalog />} />
      <Route path="/items/:id" element={<ItemDetail />} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/items"
        element={
          <ProtectedRoute>
            <AdminItems />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/items/new"
        element={
          <ProtectedRoute>
            <AdminItemForm key="create" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/items/:id/edit"
        element={
          <ProtectedRoute>
            <AdminItemForm key="edit" />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
