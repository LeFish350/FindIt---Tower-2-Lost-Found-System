// =====================================================================
// pages/Home.tsx
// Halaman utama (Homepage): Hero + Quick Search, Kategori Populer,
// dan daftar Barang Temuan Terbaru di Tower 2 ITS.
// =====================================================================
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import ItemThumbnail from "../components/ItemThumbnail";
import PublicNavbar from "../components/PublicNavbar";
import { CATEGORIES } from "../data/mockItems";
import { getCatalogItems } from "../services/itemService";
import type { PublicItem } from "../types";

export default function Home() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [latestItems, setLatestItems] = useState<PublicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    getCatalogItems({ page: 1, limit: 4 }, controller.signal)
      .then((res) => {
        setLatestItems(res.data);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") {
          setError(err.message || "Gagal memuat barang terbaru.");
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set("keyword", keyword.trim());
    if (category) params.set("category", category);
    const qs = params.toString();
    navigate(qs ? `/items?${qs}` : "/items");
  }

  return (
    <>
      <PublicNavbar />

      <section className="hero">
        <div className="container">
          <p className="hero-tag">Lost Something? Find It Here.</p>
          <h1 className="hero-title">
            Temukan Barang Hilang di Tower 2 ITS Lebih Cepat
          </h1>
          <p className="hero-desc">
            Cari berdasarkan nama barang atau kategori tanpa harus mengingat
            lantai maupun tanggal pasti barang tertinggal.
          </p>

          <form className="quick-search-box" onSubmit={handleQuickSearch}>
            <input
              type="text"
              className="input-field"
              placeholder="Cari nama atau ciri barang (contoh: tumbler, charger, KTM)..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              aria-label="Kata kunci pencarian"
            />
            <select
              className="select-field"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Pilih kategori"
            >
              <option value="">Semua Kategori</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary">
              Cari Barang
            </button>
          </form>
        </div>
      </section>

      <main className="container">
        <section className="section-block">
          <div className="section-header">
            <h2>Kategori Populer</h2>
            <Link to="/items" className="section-link">
              Lihat semua katalog →
            </Link>
          </div>
          <div className="category-grid">
            {CATEGORIES.map((cat) => (
              <Link
                key={cat}
                to={`/items?category=${encodeURIComponent(cat)}`}
                className="category-chip"
              >
                {cat}
              </Link>
            ))}
          </div>
        </section>

        <section className="section-block">
          <div className="section-header">
            <h2>Barang Temuan Terbaru</h2>
            <Link to="/items" className="section-link">
              Telusuri semua →
            </Link>
          </div>

          {loading && <p className="state-box">Memuat barang terbaru...</p>}
          {error && <p className="state-box error">{error}</p>}

          {!loading && !error && latestItems.length === 0 && (
            <p className="state-box">Belum ada data barang temuan.</p>
          )}

          {!loading && !error && latestItems.length > 0 && (
            <div className="item-grid">
              {latestItems.map((item) => (
                <article key={item.id} className="item-card">
                  <ItemThumbnail imageUrl={item.image_url} alt={item.name} />
                  <div className="item-body">
                    <div className="item-meta-top">
                      <span className="badge-category">{item.category}</span>
                      <span
                        className={`badge-status status-${item.status.toLowerCase()}`}
                      >
                        {item.status === "AVAILABLE"
                          ? "Tersedia"
                          : item.status === "CLAIM_PENDING"
                            ? "Proses Klaim"
                            : "Sudah Diambil"}
                      </span>
                    </div>
                    <h3 className="item-title">{item.name}</h3>
                    <p className="item-info">
                      {item.found_location}
                      {item.floor ? ` (Lantai ${item.floor})` : ""}
                    </p>
                    <p className="item-date">Ditemukan: {item.found_at}</p>
                    <Link to={`/items/${item.id}`} className="btn-outline">
                      Lihat Detail
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}