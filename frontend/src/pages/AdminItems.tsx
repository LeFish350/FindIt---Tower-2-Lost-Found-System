// =====================================================================
// pages/AdminItems.tsx
// Halaman Kelola Barang Admin (/admin/items):
// pencarian, filter status (termasuk arsip), ubah status, edit, arsipkan.
// =====================================================================
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AdminNavbar, Button, SearchBar } from "../components";
import { useDebounce } from "../hooks/useDebounce";
import { ApiError, resolveImageUrl } from "../services/api";
import {
  archiveItem,
  getAdminItems,
  getCategories,
  updateItem,
} from "../services/itemService";
import type { Pagination, PublicItem } from "../types";

const STATUS_LABELS: Record<string, string> = {
  AVAILABLE: "Belum Diambil",
  CLAIM_PENDING: "Proses Klaim",
  RETURNED: "Sudah Diambil",
  ARCHIVED: "Diarsipkan",
};

export default function AdminItems() {
  const navigate = useNavigate();

  const [keyword, setKeyword] = useState("");
  const debouncedKeyword = useDebounce(keyword, 400);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [categories, setCategories] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [floorFilter, setFloorFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const hasFilters = Boolean(keyword || statusFilter || categoryFilter || floorFilter || dateFrom || dateTo);

  useEffect(() => {
    const controller = new AbortController();
    getCategories(controller.signal).then((list) => {
      if (!controller.signal.aborted) setCategories(list);
    });
    return () => controller.abort();
  }, []);

  const resetFilters = () => {
    setKeyword("");
    setStatusFilter("");
    setCategoryFilter("");
    setFloorFilter("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const [items, setItems] = useState<PublicItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    total: 0,
    total_pages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadItems = useCallback(
    async (signal: AbortSignal) => {
      let correctingPage = false;
      setIsLoading(true);
      setErrorMsg(null);
      try {
        if (dateFrom && dateTo && dateFrom > dateTo) {
          setErrorMsg("Tanggal akhir tidak boleh sebelum tanggal awal.");
          return;
        }
        const res = await getAdminItems(
          {
            keyword: debouncedKeyword.trim() || undefined,
            status: statusFilter || undefined,
            category: categoryFilter || undefined,
            floor: floorFilter ? Number(floorFilter) : undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            page,
            limit: 10,
          },
          signal,
        );
        if (signal.aborted) return;
        const lastPage = Math.max(1, res.pagination.total_pages);
        if (page > lastPage) {
          correctingPage = true;
          setPage(lastPage);
          return;
        }
        setItems(res.data);
        setPagination(res.pagination);
      } catch (err) {
        if (signal.aborted || (err as Error).name === "AbortError") return;
        if (err instanceof ApiError && err.status === 401) {
          navigate("/admin/login", { replace: true });
          return;
        }
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar barang admin.",
        );
      } finally {
        if (!signal.aborted && !correctingPage) setIsLoading(false);
      }
    },
    [debouncedKeyword, statusFilter, categoryFilter, floorFilter, dateFrom, dateTo, page, navigate],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadItems(controller.signal);
    return () => controller.abort();
  }, [loadItems, reloadVersion]);

  const handleToggleStatus = async (item: PublicItem) => {
    const nextStatus = item.status === "AVAILABLE" ? "RETURNED" : "AVAILABLE";
    setBusyId(item.id);
    try {
      const form = new FormData();
      form.set("status", nextStatus);
      await updateItem(item.id, form);
      setReloadVersion((v) => v + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/admin/login", { replace: true });
        return;
      }
      window.alert(
        err instanceof Error ? err.message : "Gagal mengubah status barang.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (item: PublicItem) => {
    const ok = window.confirm(
      `Arsipkan barang "${item.name}"?\n\nBarang yang diarsipkan tidak akan tampil di katalog publik.`,
    );
    if (!ok) return;

    setBusyId(item.id);
    try {
      await archiveItem(item.id);
      setReloadVersion((v) => v + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/admin/login", { replace: true });
        return;
      }
      window.alert(
        err instanceof Error ? err.message : "Gagal mengarsipkan barang.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="public-layout">
      <AdminNavbar />

      <main className="container">
        <div className="admin-page-header">
          <div>
            <h1>Kelola Barang Temuan</h1>
            <p className="muted-text">
              Tambah, edit, ubah status pengambilan, atau arsipkan barang.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => navigate("/admin/items/new")}
          >
            + Tambah Barang
          </Button>
        </div>

        <section className="search-panel" aria-label="Filter barang admin">
          <SearchBar
            value={keyword}
            onChange={(val) => {
              setKeyword(val);
              setPage(1);
            }}
            placeholder="Cari nama barang, deskripsi, atau ciri-ciri..."
            className="search-main-row"
            showClearButton
          >
            <select
              className="select-field"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter status barang"
            >
              <option value="">Semua Status (Termasuk Arsip)</option>
              <option value="AVAILABLE">Belum Diambil</option>
              <option value="RETURNED">Sudah Diambil</option>
              <option value="ARCHIVED">Diarsipkan</option>
            </select>
          </SearchBar>
          <div className="advanced-filters">
            <div className="filter-group">
              <label htmlFor="admin-category">Kategori</label>
              <select id="admin-category" className="select-field" value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}>
                <option value="">Semua Kategori</option>
                {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <label htmlFor="admin-floor">Lantai Tower 2</label>
              <select id="admin-floor" className="select-field" value={floorFilter}
                onChange={(e) => { setFloorFilter(e.target.value); setPage(1); }}>
                <option value="">Semua Lantai</option>
                {Array.from({ length: 11 }, (_, i) => i + 1).map((fl) => (
                  <option key={fl} value={fl}>Lantai {fl}</option>
                ))}
              </select>
            </div>
            <div className="filter-group">
              <label htmlFor="admin-from">Ditemukan Dari</label>
              <input id="admin-from" type="date" className="input-field" value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} />
            </div>
            <div className="filter-group">
              <label htmlFor="admin-to">Sampai Tanggal</label>
              <input id="admin-to" type="date" className="input-field" value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setPage(1); }} />
            </div>
          </div>
          {hasFilters && <Button variant="ghost" onClick={resetFilters}>Reset Filter</Button>}
        </section>

        {!isLoading && !errorMsg && (
          <p className="result-count">
            Menampilkan <strong>{items.length}</strong> dari{" "}
            <strong>{pagination.total}</strong> barang
          </p>
        )}

        {isLoading ? (
          <div className="state-box">Memuat daftar barang...</div>
        ) : errorMsg ? (
          <div className="state-box error">{errorMsg}</div>
        ) : items.length === 0 ? (
          <div className="state-box">
            <p>{hasFilters ? "Belum ada barang yang sesuai dengan filter." : "Belum ada barang tercatat."}</p>
            <Button variant="primary" onClick={hasFilters ? resetFilters : () => navigate("/admin/items/new")}>
              {hasFilters ? "Reset Filter" : "+ Tambah Barang Pertama"}
            </Button>
          </div>
        ) : (
          <>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Foto</th>
                    <th>Barang</th>
                    <th>Lokasi & Tanggal</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const isArchived = item.status === "ARCHIVED";
                    const isBusy = busyId !== null;
                    const thumbSrc = resolveImageUrl(item.image_url);

                    return (
                      <tr key={item.id}>
                        <td>
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt={item.name}
                              className="admin-thumb"
                            />
                          ) : (
                            <div className="admin-thumb-empty">-</div>
                          )}
                        </td>
                        <td>
                          <strong>{item.name}</strong>
                          <div className="muted-text">{item.category}</div>
                        </td>
                        <td>
                          <div>
                            {item.found_location}
                            {item.floor ? ` (Lt. ${item.floor})` : ""}
                          </div>
                          <div className="muted-text">{item.found_at}</div>
                        </td>
                        <td>
                          <span
                            className={`badge-status status-${item.status.toLowerCase()}`}
                          >
                            {STATUS_LABELS[item.status] ?? item.status}
                          </span>
                        </td>
                        <td>
                          <div className="admin-row-actions">
                            {!isArchived ? (
                              <>
                                <Link
                                  to={`/admin/items/${item.id}/edit`}
                                  className="btn-secondary btn-sm"
                                >
                                  Edit
                                </Link>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => handleToggleStatus(item)}
                                >
                                  {item.status === "AVAILABLE"
                                    ? "Tandai Diambil"
                                    : "Tandai Tersedia"}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => handleArchive(item)}
                                >
                                  Arsipkan
                                </Button>
                              </>
                            ) : (
                              <span className="muted-text">
                                Sudah Diarsipkan
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination.total_pages > 1 && (
              <nav className="pagination" aria-label="Navigasi halaman admin">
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
