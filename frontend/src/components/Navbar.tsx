// =====================================================================
// components/Navbar.tsx
// Komponen navigasi atas reusable dengan logo window retro & daftar link
// yang dapat dikonfigurasi oleh halaman publik maupun halaman admin.
// =====================================================================
import type { MouseEvent, ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";

export interface NavbarItem {
  label: string;
  to: string;
  end?: boolean;
  badge?: string;
  variant?: "default" | "admin";
  title?: string;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}

export interface NavbarProps {
  brandName?: string;
  brandSub?: string;
  brandTo?: string;
  brandAriaLabel?: string;
  links?: NavbarItem[];
  rightSlot?: ReactNode;
  ariaLabel?: string;
  className?: string;
}

export function Navbar({
  brandName = "FindIt",
  brandSub = "Tower 2 ITS",
  brandTo = "/",
  brandAriaLabel = "Beranda FindIt Tower 2 ITS",
  links = [],
  rightSlot,
  ariaLabel = "Navigasi utama",
  className = "",
}: NavbarProps) {
  return (
    <header className={`public-navbar ${className}`.trim()}>
      <div className="navbar-inner">
        <Link to={brandTo} className="brand-logo" aria-label={brandAriaLabel}>
          <span className="window-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="brand-badge">{brandName}</span>
          {brandSub && <span className="brand-sub">{brandSub}</span>}
        </Link>

        {(links.length > 0 || rightSlot) && (
          <nav className="nav-links" aria-label={ariaLabel}>
            {links.map((item) =>
              item.onClick ? (
                <a
                  key={`${item.to}-${item.label}`}
                  href={item.to}
                  onClick={item.onClick}
                  className={`nav-link ${
                    item.variant === "admin" ? "nav-link-admin" : ""
                  }`.trim()}
                  title={item.title}
                >
                  <span>{item.label}</span>
                  {item.badge && <span className="admin-tag">{item.badge}</span>}
                </a>
              ) : (
                <NavLink
                  key={`${item.to}-${item.label}`}
                  to={item.to}
                  end={item.end}
                  title={item.title}
                  className={({ isActive }) =>
                    `nav-link ${
                      item.variant === "admin" ? "nav-link-admin" : ""
                    } ${isActive ? "active" : ""}`.trim()
                  }
                >
                  <span>{item.label}</span>
                  {item.badge && <span className="admin-tag">{item.badge}</span>}
                </NavLink>
              ),
            )}
            {rightSlot}
          </nav>
        )}
      </div>
    </header>
  );
}

export default Navbar;
