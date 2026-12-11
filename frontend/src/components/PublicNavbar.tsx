// =====================================================================
// components/PublicNavbar.tsx
// Navigasi atas publik dengan logo retro & konfirmasi khusus admin.
// Menggunakan komponen reusable <Navbar />.
// =====================================================================
import type { MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import Navbar, { type NavbarItem } from "./Navbar";

export default function PublicNavbar() {
  const navigate = useNavigate();

  const handleAdminClick = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const lanjut = window.confirm(
      "Perhatian: Halaman login ini hanya untuk Admin / Petugas Pengelola Barang Temuan Tower 2 ITS.\n\nApakah Anda ingin melanjutkan ke halaman Login Admin?"
    );
    if (lanjut) {
      navigate("/admin/login");
    }
  };

  const links: NavbarItem[] = [
    { label: "Beranda", to: "/", end: true },
    { label: "Katalog Barang", to: "/items" },
    {
      label: "Login Admin",
      to: "/admin/login",
      badge: "khusus admin",
      variant: "admin",
      title: "Khusus Admin / Petugas Tower 2 ITS",
      onClick: handleAdminClick,
    },
  ];

  return <Navbar links={links} />;
}