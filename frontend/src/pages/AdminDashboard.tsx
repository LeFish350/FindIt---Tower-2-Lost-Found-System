// =====================================================================
// pages/AdminDashboard.tsx
// Halaman Dashboard Admin (/admin) menampilkan ringkasan status barang
// dan daftar barang temuan terbaru.
// =====================================================================
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AdminNavbar, Button } from "../components";
import { ApiError } from "../services/api";
import { getAdminItems } from "../services/itemService";
import type { PublicItem } from "../types";

interface DashboardStats {
  total: number;
  available: number;
  returned: number;
  archived: number;
}

const STATUS_LABELS: Record<string, string> = {
  AVAILABLE: "Belum Diambil",
  CLAIM_PENDING: "Proses Klaim",
  RETURNED: "Sudah Diambil",
  ARCHIVED: "Diarsipkan",
};

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats>({
    total: 0,
    available: 0,
    returned: 0,
    archived: 0,
  });
  const [recentItems, setRecentItems] = useState<PublicItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;

    async function loadDashboard() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const [allRes, availableRes, returnedRes, archivedRes] =
          await Promise.all([
            getAdminItems({ page: 1, limit: 5 }, controller.signal),
            getAdminItems(
              { status: "AVAILABLE", page: 1, limit: 1 },
              controller.signal,
            ),
            getAdminItems(
              { status: "RETURNED", page: 1, limit: 1 },
              controller.signal,
            ),
            getAdminItems(
              { status: "ARCHIVED", page: 1, limit: 1 },
              controller.signal,
            ),
          ]);

        if (isMounted) {
          setStats({
            total: allRes.pagination.total,
            available: availableRes.pagination.total,
            returned: returnedRes.pagination.total,
            archived: archivedRes.pagination.total,
          });
          setRecentItems(allRes.data);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        if (err instanceof ApiError && err.status === 401) {
          navigate("/admin/login", { replace: true });
          return;
        }
        if (isMounted) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Gagal memuat data dashboard admin.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadDashboard();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [navigate]);

  return (
    <div className="public-layout">
      <AdminNavbar />

      <main className="container">
        <div className="admin-page-header">
          <div>
            <h1>Dashboard Admin</h1>
            <p className="muted-text">
              Ringkasan inventaris barang temuan Tower 2 ITS.
            </p>
          </div>
          <div className="admin-header-actions">
            <Button
              variant="primary"
              onClick={() => navigate("/admin/items/new")}
            >
              + Tambah Barang
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate("/admin/items")}
            >
              Kelola Barang
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="state-box">Memuat ringkasan dashboard...</div>
        ) : errorMsg ? (
          <div className="state-box error">{errorMsg}</div>
        ) : (
          <>
            <section className="stats-grid" aria-label="Statistik barang">
              <div className="stat-card stat-total">
                <span className="stat-label">Total Tercatat</span>
                <strong className="stat-value">{stats.total}</strong>
              </div>
              <div className="stat-card stat-available">
                <span className="stat-label">Belum Diambil</span>
                <strong className="stat-value">{stats.available}</strong>
              </div>
              <div className="stat-card stat-returned">
                <span className="stat-label">Sudah Diambil</span>
                <strong className="stat-value">{stats.returned}</strong>
              </div>
              <div className="stat-card stat-archived">
                <span className="stat-label">Diarsipkan</span>
                <strong className="stat-value">{stats.archived}</strong>
              </div>
            </section>

            <section className="section-block">
              <div className="section-header">
                <h2>Barang Terbaru</h2>
                <Link to="/admin/items" className="text-link">
                  Kelola Semua →
                </Link>
              </div>

              {recentItems.length === 0 ? (
                <div className="state-box">
                  Belum ada barang temuan yang tercatat.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Nama Barang</th>
                        <th>Kategori</th>
                        <th>Lokasi</th>
                        <th>Tanggal</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentItems.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.name}</strong>
                          </td>
                          <td>{item.category}</td>
                          <td>
                            {item.found_location}
                            {item.floor ? ` (Lt. ${item.floor})` : ""}
                          </td>
                          <td>{item.found_at}</td>
                          <td>
                            <span
                              className={`badge-status status-${item.status.toLowerCase()}`}
                            >
                              {STATUS_LABELS[item.status] ?? item.status}
                            </span>
                          </td>
                          <td>
                            {item.status !== "ARCHIVED" ? (
                              <Link
                                to={`/admin/items/${item.id}/edit`}
                                className="btn-secondary btn-sm"
                              >
                                Edit
                              </Link>
                            ) : (
                              <span className="muted-text">Terkunci</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
