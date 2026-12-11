// =====================================================================
// components/ItemThumbnail.tsx
// Menampilkan foto barang temuan (resolve URL backend via api.ts)
// serta placeholder retro jika barang lama belum memiliki foto.
// =====================================================================
import { useState } from "react";
import { resolveImageUrl } from "../services/api";

interface ItemThumbnailProps {
  imageUrl?: string | null;
  alt: string;
}

export default function ItemThumbnail({ imageUrl, alt }: ItemThumbnailProps) {
  const [loadError, setLoadError] = useState(false);

  const resolvedSrc = resolveImageUrl(imageUrl);
  const isMissing = !resolvedSrc;

  if (isMissing || loadError) {
    return (
      <div
        className="item-thumbnail-error"
        role="img"
        aria-label={`Foto belum tersedia untuk ${alt}`}
      >
        <strong>Foto Belum Tersedia</strong>
        <span>
          {isMissing
            ? "Arsip barang belum dilengkapi dokumentasi foto."
            : `Gambar untuk "${alt}" tidak dapat dimuat.`}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className="item-thumbnail"
      loading="lazy"
      onError={() => setLoadError(true)}
    />
  );
}