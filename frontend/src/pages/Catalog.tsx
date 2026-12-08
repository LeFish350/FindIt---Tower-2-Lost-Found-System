// =====================================================================
// pages/Catalog.tsx
// Halaman Katalog Barang (/items) dengan Smart Search & Filter Opsional.
// =====================================================================
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ItemThumbnail from "../components/ItemThumbnail";
import PublicNavbar from "../components/PublicNavbar";
import { CATEGORIES } from "../data/mockItems";
import { getCatalogItems } from "../services/itemService";
import type { Pagination, PublicItem } from "../types";

const FLOORS = Array.from({ length: 11 }, (_, idx) => idx + 1);

export default function Catalog() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [keywordInput, setKeywordInput] = useState(
    searchParams.get("keyword") ?? "",
  );
  const [notesInput, setNotesInput] = useState(searchParams.get("notes") ?? "");
  const [debouncedQuery, setDebouncedQuery] = useState({
    keyword: keywordInput,
    notes: notesInput,
  });
  const [category, setCategory] = useState(searchParams.get("category") ?? "");
  const [floor, setFloor] = useState(searchParams.get("floor") ?? "");
  const [dateFrom, setDateFrom] = useState(
    searchParams.get("date_from") ?? "",
  );
  const [dateTo, setDateTo] = useState(searchParams.get("date_to") ?? "");
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      searchParams.get("floor") ||
        searchParams.get("date_from") ||
        searchParams.get("date_to") ||
        searchParams.get("status") ||
        searchParams.get("notes"),
    ),
  );
  const [page, setPage] = useState(Number(searchParams.get("page") || 1));

  const [items, setItems] = useState<PublicItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 6,
    total: 0,
    total_pages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery({ keyword: keywordInput, notes: notesInput });
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [keywordInput, notesInput]);

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (debouncedQuery.keyword.trim())
      nextParams.set("keyword", debouncedQuery.keyword.trim());
    if (debouncedQuery.notes.trim())
      nextParams.set("notes", debouncedQuery.notes.trim());
    if (category) nextParams.set("category", category);
    if (floor) nextParams.set("floor", floor);
    if (dateFrom) nextParams.set("date_from", dateFrom);
    if (dateTo) nextParams.set("date_to", dateTo);
    if (status) nextParams.set("status", status);
    if (page > 1) nextParams.set("page", String(page));
    setSearchParams(nextParams, { replace: true });

    if (dateFrom && dateTo && dateFrom > dateTo) {
      setLoading(false);
      setError(
        "Rentang tanggal tidak valid: tanggal mulai tidak boleh melebihi tanggal akhir.",
      );
      return;
    }

    const combinedKeyword = [
      debouncedQuery.keyword.trim(),
      debouncedQuery.notes.trim(),
    ]
      .filter(Boolean)
      .join(" ");

    const controller = new AbortController();
    setLoading(true);

    getCatalogItems(
      {
        keyword: combinedKeyword || undefined,
        category: category || undefined,
        floor: floor ? Number(floor) : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        status: status || undefined,
        page,
        limit: 6,
      },
      controller.signal,
    )
      .then((res) => {
        setItems(res.data);
        setPagination(res.pagination);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") {
          setError(err.message || "Gagal memuat katalog barang.");
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [
    debouncedQuery,
    category,
    floor,
    dateFrom,
    dateTo,
    status,
    page,
    setSearchParams,
  ]);

  function handleResetFilters() {
    setKeywordInput("");
    setNotesInput("");
    setDebouncedQuery({ keyword: "", notes: "" });
    setCategory("");
    setFloor("");
    setDateFrom("");
    setDateTo("");
    setStatus("");
    setPage(1);
  }

  const hasAnyFilter = Boolean(
    keywordInput ||
      notesInput ||
      category ||
      floor ||
      dateFrom ||
      dateTo ||
      status,
  );

  return (
    <>
      <PublicNavbar />

      <main className="container">
        <div className="catalog-header">
          <div>
            <h1>Katalog Barang Temuan</h1>
            <p className="muted-text">
              Masukkan kata kunci dan/atau kategori. Filter lantai, tanggal,
              status, dan catatan bersifat opsional.
            </p>
          </div>
        </div>

        <section className="search-panel" aria-label="Pencarian dan filter">
          <div className="search-main-row">
            <input
              type="text"
              className="input-field"
              placeholder="Cari nama barang (mis. tumbler, charger, almamater)..."
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
            />

            <select
              className="select-field"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Kategori</option>
              {CATEGORIES.map((cat) => (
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
              {showAdvanced ? "Tutup Filter" : "Filter Tambahan"}
            </button>

            {hasAnyFilter && (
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
                <label htmlFor="filter-floor">Lantai (Tower 2)</label>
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
                  {FLOORS.map((f) => (
                    <option key={f} value={f}>
                      Lantai {f}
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
                  <option value="AVAILABLE">Tersedia (AVAILABLE)</option>
                  <option value="CLAIM_PENDING">
                    Proses Klaim (CLAIM_PENDING)
                  </option>
                  <option value="RETURNED">Sudah Diambil (RETURNED)</option>
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="filter-notes">
                  Catatan / Ciri Khusus (Opsional)
                </label>
                <input
                  id="filter-notes"
                  type="text"
                  className="input-field"
                  placeholder="Opsional: warna, stiker, ukuran, posisi kursi..."
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                />
              </div>
            </div>
          )}
        </section>

        {!loading && !error && (
          <p className="result-count">
            Menampilkan <strong>{items.length}</strong> dari{" "}
            <strong>{pagination.total}</strong> barang temuan
          </p>
        )}

        {loading && <div className="state-box">Mencari barang temuan...</div>}
        {error && <div className="state-box error">{error}</div>}

        {!loading && !error && items.length === 0 && (
          <div className="state-box">
            <p>
              <strong>Tidak ada barang yang cocok dengan pencarianmu.</strong>
            </p>
            <p className="muted-text">
              Coba gunakan kata kunci yang lebih umum atau hapus filter lantai,
              tanggal, dan catatan.
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                className="btn-primary"
                onClick={handleResetFilters}
              >
                Tampilkan Semua Barang
              </button>
            )}
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <div className="item-grid">
              {items.map((item) => (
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
    </>
  );
}