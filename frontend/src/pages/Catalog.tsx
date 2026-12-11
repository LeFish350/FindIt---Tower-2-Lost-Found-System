// =====================================================================
// pages/Catalog.tsx
// Halaman Katalog Barang (/items) dengan Smart Search (debounce 500ms)
// dan filter opsional lantai, rentang tanggal, serta status.
// =====================================================================
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ItemThumbnail from "../components/ItemThumbnail";
import PublicNavbar from "../components/PublicNavbar";
import { CATEGORIES } from "../data/mockItems";
import { useDebounce } from "../hooks/useDebounce";
import { getCatalogItems, getCategories } from "../services/itemService";
import type { Pagination, PublicItem } from "../types";

const FLOORS = Array.from({ length: 11 }, (_, idx) => idx + 1);

export default function Catalog() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [keywordInput, setKeywordInput] = useState(
    searchParams.get("keyword") ?? ""
  );
  const debouncedKeyword = useDebounce(keywordInput, 500);

  const [categories, setCategories] = useState<string[]>(CATEGORIES);
  const [category, setCategory] = useState(
    searchParams.get("category") ?? ""
  );
  const [floor, setFloor] = useState(searchParams.get("floor") ?? "");
  const [dateFrom, setDateFrom] = useState(
    searchParams.get("date_from") ?? ""
  );
  const [dateTo, setDateTo] = useState(searchParams.get("date_to") ?? "");
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [page, setPage] = useState(
    Math.max(1, Number(searchParams.get("page") ?? "1") || 1)
  );
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      searchParams.get("floor") ||
        searchParams.get("date_from") ||
        searchParams.get("date_to") ||
        searchParams.get("status")
    )
  );

  const [items, setItems] = useState<PublicItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 6,
    total: 0,
    total_pages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Ambil daftar kategori dari API (otomatis fallback ke mock saat USE_MOCK=true)
  useEffect(() => {
    const controller = new AbortController();
    getCategories(controller.signal).then((list) => {
      setCategories(list);
    });
    return () => controller.abort();
  }, []);

  // Sinkronisasi state filter ke URL query string
  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (debouncedKeyword.trim()) {
      nextParams.set("keyword", debouncedKeyword.trim());
    }
    if (category) nextParams.set("category", category);
    if (floor) nextParams.set("floor", floor);
    if (dateFrom) nextParams.set("date_from", dateFrom);
    if (dateTo) nextParams.set("date_to", dateTo);
    if (status) nextParams.set("status", status);
    if (page > 1) nextParams.set("page", String(page));

    setSearchParams(nextParams, { replace: true });
  }, [
    debouncedKeyword,
    category,
    floor,
    dateFrom,
    dateTo,
    status,
    page,
    setSearchParams,
  ]);

  // Ambil daftar barang sesuai filter aktif
  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;

    async function loadItems() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await getCatalogItems(
          {
            keyword: debouncedKeyword.trim() || undefined,
            category: category || undefined,
            floor: floor ? Number(floor) : undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            status: status || undefined,
            page,
            limit: 6,
          },
          controller.signal
        );
        if (isMounted) {
          setItems(res.data);
          setPagination(res.pagination);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        if (isMounted) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat memuat katalog barang."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadItems();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [debouncedKeyword, category, floor, dateFrom, dateTo, status, page]);

  const handleResetFilters = () => {
    setKeywordInput("");
    setCategory("");
    setFloor("");
    setDateFrom("");
    setDateTo("");
    setStatus("");
    setPage(1);
  };

  const hasActiveFilter = Boolean(
    keywordInput.trim() || category || floor || dateFrom || dateTo || status
  );

  return (
    <div className="public-layout">
      <PublicNavbar />

      <main className="container">
        <div className="catalog-header">
          <h1>Katalog Barang Temuan</h1>
          <p className="muted-text">
            Ketik nama atau ciri barang untuk mencari otomatis. Lokasi dan
            tanggal bersifat opsional.
          </p>
        </div>

        <section className="search-panel" aria-label="Pencarian dan filter">
          <div className="search-main-row">
            <input
              type="text"
              className="input-field"
              placeholder="Cari nama barang, merek, warna, atau keterangan..."
              value={keywordInput}
              onChange={(e) => {
                setKeywordInput(e.target.value);
                setPage(1);
              }}
              aria-label="Kata kunci pencarian"
            />

            <select
              className="select-field"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              aria-label="Filter kategori"
            >
              <option value="">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowAdvanced((prev) => !prev)}
            >
              {showAdvanced ? "Sembunyikan Filter" : "Filter Lanjutan"}
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                className="btn-ghost"
                onClick={handleResetFilters}
              >
                Reset
              </button>
            )}
          </div>

          {showAdvanced && (
            <div className="advanced-filters">
              <div className="filter-group">
                <label htmlFor="filter-floor">Lantai Tower 2 (Opsional)</label>
                <select
                  id="filter-floor"
                  className="select-field"
                  value={floor}
                  onChange={(e) => {
                    setFloor(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Semua Lantai</option>
                  {FLOORS.map((fl) => (
                    <option key={fl} value={fl}>
                      Lantai {fl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="filter-date-from">Ditemukan Dari</label>
                <input
                  id="filter-date-from"
                  type="date"
                  className="input-field"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="filter-group">
                <label htmlFor="filter-date-to">Sampai Tanggal</label>
                <input
                  id="filter-date-to"
                  type="date"
                  className="input-field"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="filter-group">
                <label htmlFor="filter-status">Status Barang</label>
                <select
                  id="filter-status"
                  className="select-field"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Semua Status</option>
                  <option value="AVAILABLE">Belum Diambil</option>
                  <option value="RETURNED">Sudah Diambil</option>
                </select>
              </div>
            </div>
          )}
        </section>

        {!isLoading && !errorMsg && (
          <p className="result-count">
            Menampilkan <strong>{items.length}</strong> dari{" "}
            <strong>{pagination.total}</strong> barang temuan
          </p>
        )}

        {isLoading ? (
          <div className="state-box">Memuat katalog barang temuan...</div>
        ) : errorMsg ? (
          <div className="state-box error">{errorMsg}</div>
        ) : items.length === 0 ? (
          <div className="state-box">
            <p>Tidak ditemukan barang temuan yang sesuai dengan pencarian.</p>
            {hasActiveFilter && (
              <button
                type="button"
                className="btn-primary"
                onClick={handleResetFilters}
              >
                Tampilkan Semua Barang
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="item-grid">
              {items.map((item) => (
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

            {pagination.total_pages > 1 && (
              <nav className="pagination" aria-label="Navigasi halaman katalog">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Sebelumnya
                </button>
                <span>
                  Halaman <strong>{pagination.page}</strong> dari{" "}
                  <strong>{pagination.total_pages}</strong>
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page >= pagination.total_pages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.total_pages, p + 1))
                  }
                >
                  Berikutnya →
                </button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}