// =====================================================================
// pages/Catalog.tsx
// Halaman Katalog Barang (/items) dengan Smart Search (debounce 500ms)
// dan filter opsional lantai, rentang tanggal, serta status.
// =====================================================================
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Button,
  Input,
  ItemCard,
  PublicNavbar,
  SearchBar,
} from "../components";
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
          <SearchBar
            value={keywordInput}
            onChange={(val) => {
              setKeywordInput(val);
              setPage(1);
            }}
            placeholder="Cari nama barang, merek, warna, atau keterangan..."
            ariaLabel="Kata kunci pencarian"
            className="search-main-row"
          >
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

            <Button
              variant="secondary"
              onClick={() => setShowAdvanced((prev) => !prev)}
            >
              {showAdvanced ? "Sembunyikan Filter" : "Filter Lanjutan"}
            </Button>

            {hasActiveFilter && (
              <Button variant="ghost" onClick={handleResetFilters}>
                Reset
              </Button>
            )}
          </SearchBar>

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

              <Input
                id="filter-date-from"
                type="date"
                label="Ditemukan Dari"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />

              <Input
                id="filter-date-to"
                type="date"
                label="Sampai Tanggal"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />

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
              <Button variant="primary" onClick={handleResetFilters}>
                Tampilkan Semua Barang
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="item-grid">
              {items.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>

            {pagination.total_pages > 1 && (
              <nav className="pagination" aria-label="Navigasi halaman katalog">
                <Button
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Sebelumnya
                </Button>
                <span>
                  Halaman <strong>{pagination.page}</strong> dari{" "}
                  <strong>{pagination.total_pages}</strong>
                </span>
                <Button
                  variant="secondary"
                  disabled={page >= pagination.total_pages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.total_pages, p + 1))
                  }
                >
                  Berikutnya →
                </Button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}