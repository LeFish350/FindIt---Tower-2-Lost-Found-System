// =====================================================================
// components/PublicNavbar.tsx
// Navigasi utama untuk halaman publik FindIt (Beranda, Katalog, Admin).
// =====================================================================
import { Link, NavLink } from "react-router-dom";

export default function PublicNavbar() {
  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="navbar-brand">
          <span className="brand-badge">FindIt</span>
          <span className="brand-sub">Tower 2 ITS</span>
        </Link>

        <nav className="navbar-links" aria-label="Navigasi utama">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              isActive ? "nav-link active" : "nav-link"
            }
          >
            Beranda
          </NavLink>
          <NavLink
            to="/items"
            className={({ isActive }) =>
              isActive ? "nav-link active" : "nav-link"
            }
          >
            Katalog Barang
          </NavLink>
          <Link to="/admin/login" className="nav-admin-btn">
            Login Admin
          </Link>
        </nav>
      </div>
    </header>
  );
}