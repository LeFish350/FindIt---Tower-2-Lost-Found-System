// =====================================================================
// pages/Home.tsx
// Halaman Beranda publik FindIt Tower 2 ITS.
// =====================================================================
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ItemCard, PublicNavbar, SearchBar } from "../components";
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

  const handleQuickSearch = (keyword: string) => {
    const trimmed = keyword.trim();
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

          <SearchBar
            value={quickKeyword}
            onChange={setQuickKeyword}
            onSubmit={handleQuickSearch}
            placeholder="Contoh: tumbler hitam, charger Lenovo, jaket almamater..."
            ariaLabel="Kata kunci barang hilang"
            buttonLabel="Cari Barang"
            className="hero-search-form"
          />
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
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}