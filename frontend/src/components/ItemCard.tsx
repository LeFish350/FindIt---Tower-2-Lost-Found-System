// =====================================================================
// components/ItemCard.tsx
// Komponen card barang temuan reusable bergaya mini browser window.
// API Contract v2.0.
// =====================================================================
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { PublicItem } from "../types";
import ItemThumbnail from "./ItemThumbnail";

export interface ItemCardProps {
  item: PublicItem;
  windowTitle?: string;
  actionLabel?: string;
  actionTo?: string;
  footerSlot?: ReactNode;
  className?: string;
}

const STATUS_LABELS: Record<string, string> = {
  REPORTED: "Menunggu Verifikasi",
  AVAILABLE: "Belum Diambil",
  REJECTED: "Ditolak",
  RETURNED: "Sudah Diambil",
  ARCHIVED: "Diarsipkan",
};

export function ItemCard({
  item,
  windowTitle = "Lost & Found Tower 2",
  actionLabel = "Lihat Detail",
  actionTo,
  footerSlot,
  className = "",
}: ItemCardProps) {
  const detailPath = actionTo ?? `/items/${item.id}`;
  const statusLabel = STATUS_LABELS[item.status] ?? item.status;

  return (
    <article className={`item-card ${className}`.trim()}>
      <div className="item-window-bar">
        <span className="window-dots-sm" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="window-title">{windowTitle}</span>
      </div>

      <ItemThumbnail imageUrl={item.image_url} alt={item.name} />

      <div className="item-body">
        <div className="item-meta-top">
          <span className="badge-category">{item.category}</span>
          <span className={`badge-status status-${item.status.toLowerCase()}`}>
            {statusLabel}
          </span>
        </div>

        <h3 className="item-title">{item.name}</h3>
        {item.description && <p className="item-desc">{item.description}</p>}

        {item.tags && item.tags.length > 0 && (
          <div className="my-2 flex flex-wrap gap-1.5" aria-label="Tag barang">
            {item.tags.map((tag) => (
              <span
                key={tag}
                className="inline-block border border-black bg-[#FEF08A] px-2 py-0.5 text-xs font-bold text-black"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <p className="item-info">
          Lokasi: {item.found_location}
          {item.floor ? ` (Lantai ${item.floor})` : ""}
        </p>
        <p className="item-date">Ditemukan: {item.found_at}</p>

        {footerSlot ?? (
          <Link to={detailPath} className="btn-outline">
            {actionLabel}
          </Link>
        )}
      </div>
    </article>
  );
}

export default ItemCard;