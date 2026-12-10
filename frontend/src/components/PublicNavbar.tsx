// =====================================================================
// components/PublicNavbar.tsx
// Navigasi atas publik dengan logo retro & konfirmasi khusus admin.
// =====================================================================
import type { MouseEvent } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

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

  return (
    <header className="public-navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand-logo" aria-label="Beranda FindIt Tower 2 ITS">
          <span className="window-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="brand-badge">FindIt</span>
          <span className="brand-sub">Tower 2 ITS</span>
        </Link>

        <nav className="nav-links" aria-label="Navigasi utama">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `nav-link ${isActive ? "active" : ""}`
            }
          >
            Beranda
          </NavLink>
          <NavLink
            to="/items"
            className={({ isActive }) =>
              `nav-link ${isActive ? "active" : ""}`
            }
          >
            Katalog Barang
          </NavLink>
          <a
            href="/admin/login"
            onClick={handleAdminClick}
            className="nav-link nav-link-admin"
            title="Khusus Admin / Petugas Tower 2 ITS"
          >
            <span>Login Admin</span>
            <span className="admin-tag">khusus admin</span>
          </a>
        </nav>
      </div>
    </header>
  );
}