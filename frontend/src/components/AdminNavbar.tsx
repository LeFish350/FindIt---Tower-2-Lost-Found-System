// =====================================================================
// components/AdminNavbar.tsx
// Navigasi atas untuk halaman Admin FindIt Tower 2 ITS.
// Menggunakan komponen reusable <Navbar /> dan <Button />.
// =====================================================================
import { useNavigate } from "react-router-dom";
import { logoutAdmin } from "../services/authService";
import Button from "./Button";
import Navbar, { type NavbarItem } from "./Navbar";

export default function AdminNavbar() {
  const navigate = useNavigate();

  const links: NavbarItem[] = [
    { label: "Dashboard", to: "/admin", end: true },
    { label: "Kelola Barang", to: "/admin/items", end: true },
    { label: "Tambah Barang", to: "/admin/items/new" },
    { label: "Katalog Publik", to: "/" },
  ];

  const handleLogout = () => {
    logoutAdmin();
    navigate("/admin/login", { replace: true });
  };

  return (
    <Navbar
      brandSub="Admin Panel"
      brandTo="/admin"
      brandAriaLabel="Dashboard Admin FindIt Tower 2 ITS"
      links={links}
      ariaLabel="Navigasi admin"
      rightSlot={
        <Button variant="ghost" size="sm" onClick={handleLogout}>
          Keluar
        </Button>
      }
    />
  );
}
