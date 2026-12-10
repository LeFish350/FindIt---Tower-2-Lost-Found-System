// =====================================================================
// pages/Home.tsx
// Halaman Beranda publik FindIt Tower 2 ITS.
// =====================================================================
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import ItemThumbnail from "../components/ItemThumbnail";
import PublicNavbar from "../components/PublicNavbar";
import { CATEGORIES } from "../data/mockItems";
import { getCatalogItems, getCategories } from "../services/itemService";
import type { PublicItem } from "../types";

export default function Home() {
  const navigate = useNavigate();
  const [quickKeyword, setQuickKeyword] = useState("");
  const [categories, setCategories] = useState<string[]>(CATEGORIES);
  const [recentItems, setRecentItems] = useState<PublicItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getCategories(controller.signal).then((list) => {
      setCategories(list);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;

    async function loadRecent() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await getCatalogItems({ page: 1, limit: 3 }, controller.signal);
        if (isMounted) {
          setRecentItems(res.data);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        if (isMounted) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Gagal memuat daftar barang temuan terbaru."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadRecent();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  const handleQuickSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = quickKeyword.trim();
    if (trimmed) {
      navigate(`/items?keyword=${encodeURIComponent(trimmed)}`);
    } else {
      navigate("/items");
    }
  };

  return (
    <div className="public-layout">
      <PublicNavbar />

      <section className="hero-section">
        <div className="hero-content">
          <span className="hero-badge">LOST & FOUND · TOWER 2 ITS</span>
          <h1>Kehilangan Barang di Gedung Tower 2 ITS?</h1>
          <p className="hero-subtitle">
            Cari barang temuan berdasarkan nama barang atau kategori tanpa harus
            menghafal lokasi lantai dan tanggal kejadian.
          </p>

          <form onSubmit={handleQuickSearch} className="hero-search-form">
            <input
              type="text"
              className="input-field"
              placeholder="Contoh: tumbler hitam, charger Lenovo, jaket almamater..."
              value={quickKeyword}
              onChange={(e) => setQuickKeyword(e.target.value)}
              aria-label="Kata kunci barang hilang"
            />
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
            <Link to="/items" className="text-link">
              Lihat Semua Katalog →
            </Link>
          </div>

          <div className="category-chips">
            {categories.map((cat) => (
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
            <Link to="/items" className="text-link">
              Selengkapnya →
            </Link>
          </div>

          {isLoading ? (
            <div className="state-box">Memuat data barang temuan...</div>
          ) : errorMsg ? (
            <div className="state-box error">{errorMsg}</div>
          ) : recentItems.length === 0 ? (
            <div className="state-box">
              Belum ada data barang temuan yang tercatat.
            </div>
          ) : (
            <div className="item-grid">
              {recentItems.map((item) => (
                <article key={item.id} className="item-card">
                  <div className="item-window-bar">
                    <span className="window-dots-sm" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="window-title">Lost & Found Tower 2</span>
                  </div>

                  <ItemThumbnail imageUrl={item.image_url} alt={item.name} />

                  <div className="item-body">
                    <div className="item-meta-top">
                      <span className="badge-category">{item.category}</span>
                      <span
                        className={`badge-status status-${item.status.toLowerCase()}`}
                      >
                        {item.status === "AVAILABLE"
                          ? "Belum Diambil"
                          : "Sudah Diambil"}
                      </span>
                    </div>

                    <h3 className="item-title">{item.name}</h3>
                    {item.description && (
                      <p className="item-desc">{item.description}</p>
                    )}
                    <p className="item-info">
                      Lokasi: {item.found_location}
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
    </div>
  );
}