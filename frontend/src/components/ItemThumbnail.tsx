// =====================================================================
// components/ItemThumbnail.tsx
// Menampilkan foto barang temuan; menampilkan error state jika foto kosong/rusak.
// =====================================================================
import { useState } from "react";

interface ItemThumbnailProps {
  imageUrl?: string;
  alt: string;
}

export default function ItemThumbnail({ imageUrl, alt }: ItemThumbnailProps) {
  const [loadError, setLoadError] = useState(false);

  const isMissing = !imageUrl || imageUrl.trim() === "";

  if (isMissing || loadError) {
    return (
      <div className="item-thumbnail-error" role="alert">
        <strong>Error Foto Barang</strong>
        <span>
          {isMissing
            ? "Data tidak valid: foto barang wajib tersedia."
            : `Gagal memuat file gambar untuk "${alt}".`}
        </span>
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={alt}
      className="item-thumbnail"
      loading="lazy"
      onError={() => setLoadError(true)}
    />
  );
}