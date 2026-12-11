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
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await getAdminItems(
          {
            keyword: debouncedKeyword.trim() || undefined,
            status: statusFilter || undefined,
            page,
            limit: 10,
          },
          signal,
        );
        setItems(res.data);
        setPagination(res.pagination);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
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
        setIsLoading(false);
      }
    },
    [debouncedKeyword, statusFilter, page, navigate],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadItems(controller.signal);
    return () => controller.abort();
  }, [loadItems]);

  const handleToggleStatus = async (item: PublicItem) => {
    const nextStatus = item.status === "AVAILABLE" ? "RETURNED" : "AVAILABLE";
    setBusyId(item.id);
    try {
      const form = new FormData();
      form.set("status", nextStatus);
      await updateItem(item.id, form);
      await loadItems();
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
      await loadItems();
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
            placeholder="Cari nama barang, kategori, atau lokasi..."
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
            <p>Belum ada barang yang sesuai dengan filter.</p>
            <Button
              variant="primary"
              onClick={() => navigate("/admin/items/new")}
            >
              + Tambah Barang Pertama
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
                    const isBusy = busyId === item.id;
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
