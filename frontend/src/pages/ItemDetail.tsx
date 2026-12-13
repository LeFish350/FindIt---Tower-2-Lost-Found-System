// =====================================================================
// pages/ItemDetail.tsx
// Halaman Detail Barang Temuan (/items/:id).
// API Contract v2.0.
// =====================================================================
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, ItemThumbnail, PublicNavbar } from "../components";
import { getItemDetail } from "../services/itemService";
import type { PublicItem } from "../types";

const STATUS_LABELS: Record<string, string> = {
  REPORTED: "Menunggu Verifikasi",
  AVAILABLE: "Belum Diambil",
  REJECTED: "Ditolak",
  RETURNED: "Sudah Diambil",
  ARCHIVED: "Diarsipkan",
};

export default function ItemDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [item, setItem] = useState<PublicItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setErrorMsg("ID barang tidak valid.");
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    let isMounted = true;

    async function loadDetail() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const data = await getItemDetail(id!, controller.signal);
        if (isMounted) setItem(data);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        if (isMounted) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Gagal memuat detail barang temuan.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadDetail();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [id]);

  return (
    <div className="public-layout">
      <PublicNavbar />

      <main className="container">
        <div className="detail-top-actions">
          <Button variant="secondary" onClick={() => navigate(-1)}>
            ← Kembali
          </Button>
          <Link to="/items" className="text-link">
            Lihat Semua Katalog →
          </Link>
        </div>

        {isLoading ? (
          <div className="state-box">Memuat detail barang temuan...</div>
        ) : errorMsg || !item ? (
          <div className="state-box error">
            <p>{errorMsg ?? "Barang temuan tidak ditemukan."}</p>
            <Link to="/items" className="btn-primary">
              Kembali ke Katalog
            </Link>
          </div>
        ) : (
          <article className="detail-window">
            <div className="item-window-bar">
              <span className="window-dots-sm" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="window-title">Detail Barang · Tower 2 ITS</span>
            </div>

            <div className="detail-grid">
              <div className="detail-media">
                <ItemThumbnail imageUrl={item.image_url} alt={item.name} />
              </div>

              <div className="detail-content">
                <div className="item-meta-top">
                  <span className="badge-category">{item.category}</span>
                  <span
                    className={`badge-status status-${item.status.toLowerCase()}`}
                  >
                    {STATUS_LABELS[item.status] ?? item.status}
                  </span>
                </div>

                <h1 className="detail-title">{item.name}</h1>

                {item.description && (
                  <p className="detail-description">{item.description}</p>
                )}

                {item.tags && item.tags.length > 0 && (
                  <div
                    className="mb-4 flex flex-wrap gap-2"
                    aria-label="Tag ciri barang"
                  >
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-block border-2 border-black bg-[#FEF08A] px-2.5 py-0.5 text-xs font-bold text-black shadow-[2px_2px_0px_#000]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <dl className="detail-meta-list">
                  <div>
                    <dt>Lokasi Ditemukan</dt>
                    <dd>{item.found_location}</dd>
                  </div>
                  <div>
                    <dt>Lantai</dt>
                    <dd>
                      {item.floor !== null ? `Lantai ${item.floor}` : "-"}
                    </dd>
                  </div>
                  <div>
                    <dt>Tanggal Ditemukan</dt>
                    <dd>{item.found_at}</dd>
                  </div>
                  <div>
                    <dt>ID Barang</dt>
                    <dd className="detail-uuid">{item.id}</dd>
                  </div>
                </dl>

                <div className="detail-claim-box">
                  <strong>Informasi Pengambilan Barang</strong>
                  <p>
                    {item.status === "AVAILABLE"
                      ? "Barang ini masih tersimpan di pos layanan / ruang pengelola barang temuan Tower 2 ITS. Silakan datangi petugas dengan membawa identitas diri (KTM/KTP) dan sebutkan ciri khusus barang."
                      : "Barang ini tercatat sudah diambil oleh pemiliknya."}
                  </p>
                </div>
              </div>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}