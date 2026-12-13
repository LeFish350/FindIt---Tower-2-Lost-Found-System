// =====================================================================
// pages/AdminDashboard.tsx
// Dashboard Admin (/admin) berbasis API Contract v2.0:
// GET /api/admin/dashboard/summary — total, by_status, by_category,
// recent_logs. Refresh saat mount, saat fokus, setelah mutasi, dan
// polling 15 detik selama halaman terbuka.
// =====================================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AdminNavbar, Button, StatusBadge } from "../components";
import {
  ITEM_STATUS_ORDER,
  activityLabel,
  statusMeta,
} from "../data/itemStatus";
import { ApiError } from "../services/api";
import { getDashboardSummary } from "../services/itemService";
import type {
  DashboardSummaryResponse,
  ItemStatus,
} from "../types";

const EMPTY_BY_STATUS: Record<ItemStatus, number> = {
  REPORTED: 0,
  AVAILABLE: 0,
  REJECTED: 0,
  RETURNED: 0,
  ARCHIVED: 0,
};

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "—";
  return dateTimeFormatter.format(date);
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const isMounted = useRef(true);
  const hasLoaded = useRef(false);
  const activeController = useRef<AbortController | null>(null);

  const loadSummary = useCallback(async () => {
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;

    if (hasLoaded.current) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const data = await getDashboardSummary(controller.signal);
      if (!isMounted.current || controller.signal.aborted) return;
      setSummary(data);
      setErrorMsg(null);
      setRefreshError(null);
      setLastUpdated(new Date());
      hasLoaded.current = true;
    } catch (err) {
      if (
        !isMounted.current ||
        controller.signal.aborted ||
        (err as Error).name === "AbortError"
      ) {
        return;
      }
      if (err instanceof ApiError && err.status === 401) {
        navigate("/admin/login", { replace: true });
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : "Gagal memuat ringkasan dashboard admin.";
      if (hasLoaded.current) setRefreshError(message);
      else setErrorMsg(message);
    } finally {
      if (isMounted.current && !controller.signal.aborted) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [navigate]);

  useEffect(() => {
    isMounted.current = true;
    loadSummary();

    const interval = window.setInterval(loadSummary, 15_000);
    const handleFocus = () => loadSummary();
    const handleItemsChanged = () => loadSummary();

    window.addEventListener("focus", handleFocus);
    window.addEventListener("findit:items-changed", handleItemsChanged);

    return () => {
      isMounted.current = false;
      activeController.current?.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("findit:items-changed", handleItemsChanged);
    };
  }, [loadSummary]);

  const byStatus = summary?.by_status ?? EMPTY_BY_STATUS;
  const total = summary?.total ?? 0;
  const reported = byStatus.REPORTED ?? 0;
  const categories = summary?.by_category ?? [];
  const logs = (summary?.recent_logs ?? []).slice(0, 10);
  const maxCategoryCount = Math.max(1, ...categories.map((row) => row.count));

  const statusCards = ITEM_STATUS_ORDER.map((status) => {
    const meta = statusMeta(status);
    return {
      status,
      label: meta.label,
      value: byStatus[status] ?? 0,
      description: meta.description,
      className: `stat-${status.toLowerCase()}`,
      to: `/admin/items?status=${status}`,
    };
  });

  return (
    <div className="public-layout">
      <AdminNavbar />

      <main className="container">
        <div className="admin-page-header">
          <div>
            <h1>Dashboard Admin</h1>
            <p className="muted-text">
              Ringkasan inventaris barang temuan Tower 2 ITS berdasarkan API
              Contract v2.0.
            </p>
          </div>
          <div className="admin-header-actions">
            <Button
              variant="secondary"
              onClick={loadSummary}
              isLoading={isRefreshing}
            >
              Muat Ulang
            </Button>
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

        {!isLoading && !errorMsg && (
          <div className="dashboard-sync" aria-live="polite">
            <span>
              {lastUpdated
                ? `Diperbarui pukul ${formatClock(lastUpdated)}`
                : "Belum diperbarui"}
            </span>
            <span className="dashboard-sync-separator">·</span>
            <span>Otomatis diperbarui setiap 15 detik</span>
            {refreshError && (
              <span className="dashboard-sync-warning">
                Gagal memperbarui: {refreshError}
              </span>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="state-box">Memuat ringkasan dashboard...</div>
        ) : errorMsg ? (
          <div className="state-box error" role="alert">
            <p>{errorMsg}</p>
            <Button variant="secondary" onClick={loadSummary}>
              Coba Lagi
            </Button>
          </div>
        ) : (
          <>
            {reported > 0 && (
              <div className="action-callout" role="status">
                <div>
                  <strong>{reported} laporan menunggu verifikasi.</strong>
                  <p className="muted-text">
                    Setujui atau tolak laporan agar status barang jelas dan
                    katalog publik tetap akurat.
                  </p>
                </div>
                <Link
                  to="/admin/items?status=REPORTED"
                  className="btn-primary btn-sm"
                >
                  Verifikasi Sekarang →
                </Link>
              </div>
            )}

            <section className="stats-grid" aria-label="Statistik barang">
              <Link
                to="/admin/items"
                className="stat-card stat-total stat-card-link"
                aria-label={`Total tercatat ${total} barang. Buka semua barang.`}
              >
                <span className="stat-label">Total Tercatat</span>
                <strong className="stat-value">{total}</strong>
                <span className="stat-hint">Termasuk barang arsip</span>
              </Link>

              {statusCards.map((card) => (
                <Link
                  key={card.status}
                  to={card.to}
                  className={`stat-card ${card.className} stat-card-link`}
                  aria-label={`${card.label} ${card.value} barang. Buka daftar ${card.label}.`}
                >
                  <span className="stat-label">{card.label}</span>
                  <strong className="stat-value">{card.value}</strong>
                  <span className="stat-hint">{card.description}</span>
                </Link>
              ))}
            </section>

            <div className="dashboard-grid">
              <section className="dashboard-panel">
                <div className="section-header">
                  <h2>Barang per Kategori</h2>
                  <span className="muted-text">{total} barang</span>
                </div>

                {categories.length === 0 ? (
                  <div className="state-box">
                    Belum ada data kategori. Tambahkan barang terlebih dahulu.
                  </div>
                ) : (
                  <ul className="category-bars">
                    {categories.map((row) => {
                      const width = Math.max(
                        4,
                        Math.round((row.count / maxCategoryCount) * 100),
                      );
                      return (
                        <li key={row.category} className="category-bar-row">
                          <div className="category-bar-label">
                            <span>{row.category}</span>
                            <strong>{row.count}</strong>
                          </div>
                          <div
                            className="category-bar-track"
                            role="img"
                            aria-label={`${row.category}: ${row.count} barang`}
                          >
                            <span
                              className="category-bar-fill"
                              style={{ width: `${width}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="dashboard-panel">
                <div className="section-header">
                  <h2>Aktivitas Terbaru</h2>
                  <span className="muted-text">Maksimal 10 log</span>
                </div>

                {logs.length === 0 ? (
                  <div className="state-box">
                    Belum ada aktivitas tercatat. Log akan muncul setelah barang
                    dicatat, diverifikasi, diserahkan, atau diarsipkan.
                  </div>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table dashboard-log-table">
                      <thead>
                        <tr>
                          <th>Waktu</th>
                          <th>Barang</th>
                          <th>Aksi</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.map((log) => (
                          <tr key={log.id}>
                            <td className="log-time">
                              {formatDateTime(log.created_at)}
                            </td>
                            <td>
                              <strong>{log.item_name}</strong>
                            </td>
                            <td>{activityLabel(log.action)}</td>
                            <td>
                              <div className="log-transition">
                                {log.status_from && (
                                  <StatusBadge
                                    status={log.status_from}
                                    short
                                  />
                                )}
                                <span aria-hidden="true">→</span>
                                {log.status_to && (
                                  <StatusBadge status={log.status_to} short />
                                )}
                                {!log.status_from && !log.status_to && (
                                  <span className="muted-text">—</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            <p className="dashboard-footnote">
              Dashboard membaca agregat seluruh data (bukan hanya halaman
              pertama). Gunakan kartu status untuk membuka daftar barang yang
              sesuai.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
