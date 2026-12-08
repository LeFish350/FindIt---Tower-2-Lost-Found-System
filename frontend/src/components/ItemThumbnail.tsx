// =====================================================================
// components/ItemThumbnail.tsx
// Menampilkan foto barang dengan fallback otomatis jika URL kosong/gagal.
// =====================================================================
import { useState } from "react";
import { resolveImageUrl } from "../services/api";

interface ItemThumbnailProps {
  imageUrl: string;
  alt: string;
}

export default function ItemThumbnail({ imageUrl, alt }: ItemThumbnailProps) {
  const [hasError, setHasError] = useState(false);
  const resolved = resolveImageUrl(imageUrl);

  if (!resolved || hasError) {
    return (
      <div className="item-thumb">
        <span>Foto Belum Tersedia</span>
      </div>
    );
  }

  return (
    <div className="item-thumb">
      <img
        src={resolved}
        alt={alt}
        loading="lazy"
        onError={() => setHasError(true)}
      />
    </div>
  );
}