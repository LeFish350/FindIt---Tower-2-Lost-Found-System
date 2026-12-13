// =====================================================================
// pages/AdminItems.tsx
// Kelola Barang Admin (/admin/items) sesuai API Contract v2.0:
// - filter status 5 nilai, kategori, lantai, lokasi, tanggal, sorting
// - verifikasi REPORTED (APPROVE/REJECT), serah-terima AVAILABLE,
//   arsip RETURNED/REJECTED
// - status TIDAK diubah lewat PATCH metadata.
// =====================================================================
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  AdminNavbar,
  Button,
  Input,
  Modal,
  SearchBar,
  StatusBadge,
} from "../components";
import {
  ITEM_STATUS_META,
  ITEM_STATUS_ORDER,
  statusActions,
  statusMeta,
} from "../data/itemStatus";
import { useDebounce } from "../hooks/useDebounce";
import { ApiError, resolveImageUrl } from "../services/api";
import {
  archiveItem,
  claimItem,
  getAdminItems,
  getCategories,
  verifyItem,
} from "../services/itemService";
import type {
  ClaimItemPayload,
  ItemSortBy,
  ItemStatus,
  Pagination,
  PublicItem,
} from "../types";

interface AdminLocationState {
  notice?: string;
}

const PAGE_SIZE = 10;
const EMPTY_PAGINATION: Pagination = {
  page: 1,
  limit: PAGE_SIZE,
  total: 0,
  total_pages: 0,
};

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function nextStepLabel(status: string): string {
  switch (status) {
    case "REPORTED":
      return "Perlu diverifikasi";
    case "AVAILABLE":
      return "Siap diserahkan";
    case "RETURNED":
      return "Siap diarsipkan";
    case "REJECTED":
      return "Siap diarsipkan";
    case "ARCHIVED":
      return "Terkunci";
    default:
      return "";
  }
}

export default function AdminItems() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlStatusRaw = searchParams.get("status") ?? "";
  const urlStatus = ITEM_STATUS_ORDER.includes(urlStatusRaw as ItemStatus)
    ? (urlStatusRaw as ItemStatus)
    : "";

  const [keyword, setKeyword] = useState("");
  const debouncedKeyword = useDebounce(keyword, 400);
  const [statusFilter, setStatusFilter] = useState(urlStatus);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [floorFilter, setFloorFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const debouncedLocation = useDebounce(locationFilter, 400);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"" | ItemSortBy>("");
  const [page, setPage] = useState(1);
  const [reloadVersion, setReloadVersion] = useState(0);

  const [categories, setCategories] = useState<string[]>([]);
  const [items, setItems] = useState<PublicItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>(EMPTY_PAGINATION);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [verifyTarget, setVerifyTarget] = useState<PublicItem | null>(null);
  const [verifyAction, setVerifyAction] = useState<"APPROVE" | "REJECT">(
    "APPROVE",
  );
  const [verifyNote, setVerifyNote] = useState("");
  const [claimTarget, setClaimTarget] = useState<PublicItem | null>(null);
  const [claimForm, setClaimForm] = useState<ClaimItemPayload>({
    claimant_name: "",
    claimant_contact: "",
    proof_description: "",
  });
  const [archiveTarget, setArchiveTarget] = useState<PublicItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasFilters = Boolean(
    keyword ||
      statusFilter ||
      categoryFilter ||
      floorFilter ||
      locationFilter ||
      dateFrom ||
      dateTo ||
      sortBy,
  );

  useEffect(() => {
    setStatusFilter(urlStatus);
    setPage(1);
  }, [urlStatus]);

  useEffect(() => {
    const stateNotice = (location.state as AdminLocationState | null)?.notice;
    if (!stateNotice) return;
    setNotice(stateNotice);
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: null,
    });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    const controller = new AbortController();
    getCategories(controller.signal).then((list) => {
      if (!controller.signal.aborted) setCategories(list);
    });
    return () => controller.abort();
  }, []);

  const changeStatusFilter = (value: string) => {
    setStatusFilter(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value) next.set("status", value);
    else next.delete("status");
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setKeyword("");
    setStatusFilter("");
    setCategoryFilter("");
    setFloorFilter("");
    setLocationFilter("");
    setDateFrom("");
    setDateTo("");
    setSortBy("");
    setPage(1);
    const next = new URLSearchParams(searchParams);
    next.delete("status");
    setSearchParams(next, { replace: true });
  };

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
            location: debouncedLocation.trim() || undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            sortBy: sortBy || undefined,
            page,
            limit: PAGE_SIZE,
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
    [
      debouncedKeyword,
      statusFilter,
      categoryFilter,
      floorFilter,
      debouncedLocation,
      dateFrom,
      dateTo,
      sortBy,
      page,
      navigate,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadItems(controller.signal);
    return () => controller.abort();
  }, [loadItems, reloadVersion]);

  const notifyItemsChanged = () => {
    window.dispatchEvent(new Event("findit:items-changed"));
  };

  const finishAction = (message: string) => {
    setNotice(message);
    setActionError(null);
    setReloadVersion((value) => value + 1);
    notifyItemsChanged();
  };

  const handleActionError = (err: unknown, closeOnConflict?: () => void) => {
    if (err instanceof ApiError && err.status === 401) {
      navigate("/admin/login", { replace: true });
      return;
    }
    // 409 = status sudah berubah (mungkin diproses admin lain). Tutup dialog
    // dan muat ulang daftar agar UI tidak menampilkan data basi.
    if (err instanceof ApiError && err.status === 409 && closeOnConflict) {
      closeOnConflict();
      finishAction(
        `${err.message} Daftar barang dimuat ulang agar status terbaru terlihat.`,
      );
      return;
    }
    setActionError(
      err instanceof Error ? err.message : "Aksi gagal diproses.",
    );
  };

  const openVerify = (item: PublicItem) => {
    setVerifyTarget(item);
    setVerifyAction("APPROVE");
    setVerifyNote("");
    setActionError(null);
  };

  const handleVerify = async () => {
    if (!verifyTarget || isSubmitting) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await verifyItem(verifyTarget.id, {
        action: verifyAction,
        note: verifyNote.trim() || undefined,
      });
      const name = verifyTarget.name;
      setVerifyTarget(null);
      finishAction(
        verifyAction === "APPROVE"
          ? `Laporan "${name}" disetujui. Barang kini tampil di katalog publik sebagai Belum Diambil.`
          : `Laporan "${name}" ditolak. Barang tetap tidak tampil di katalog publik.`,
      );
    } catch (err) {
      handleActionError(err, () => setVerifyTarget(null));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openClaim = (item: PublicItem) => {
    setClaimTarget(item);
    setClaimForm({
      claimant_name: "",
      claimant_contact: "",
      proof_description: "",
    });
    setActionError(null);
  };

  const handleClaim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!claimTarget || isSubmitting) return;

    const payload: ClaimItemPayload = {
      claimant_name: claimForm.claimant_name.trim(),
      claimant_contact: claimForm.claimant_contact.trim(),
      proof_description: claimForm.proof_description.trim(),
    };

    if (
      !payload.claimant_name ||
      !payload.claimant_contact ||
      !payload.proof_description
    ) {
      setActionError("Nama pemilik, kontak, dan ciri barang wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    try {
      await claimItem(claimTarget.id, payload);
      const name = claimTarget.name;
      setClaimTarget(null);
      finishAction(
        `"${name}" ditandai Sudah Diambil. Barang kini siap diarsipkan.`,
      );
    } catch (err) {
      handleActionError(err, () => setClaimTarget(null));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget || isSubmitting) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await archiveItem(archiveTarget.id);
      const name = archiveTarget.name;
      setArchiveTarget(null);
      finishAction(
        `"${name}" berhasil diarsipkan dan tidak lagi tampil di katalog publik.`,
      );
    } catch (err) {
      handleActionError(err, () => setArchiveTarget(null));
    } finally {
      setIsSubmitting(false);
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
              Verifikasi laporan baru, catat serah-terima, lalu arsipkan barang
              yang selesai. Status mengikuti alur API Contract v2.0.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => navigate("/admin/items/new")}
          >
            + Tambah Barang
          </Button>
        </div>

        <div
          className="workflow-diagram"
          role="group"
          aria-label="Alur status barang: Menunggu ke Tersedia, Diambil, lalu Arsip; atau Menunggu ditolak, lalu Arsip."
        >
          <div className="workflow-lane">
            {(["REPORTED", "AVAILABLE", "RETURNED", "ARCHIVED"] as const).map(
              (status, index, lane) => (
                <span key={status} className="workflow-step">
                  <StatusBadge status={status} short />
                  {index < lane.length - 1 && (
                    <span className="workflow-arrow" aria-hidden="true">
                      →
                    </span>
                  )}
                </span>
              ),
            )}
          </div>

          <div className="workflow-lane workflow-lane-branch">
            <span className="workflow-branch-marker" aria-hidden="true">
              ↳
            </span>
            {(["REJECTED", "ARCHIVED"] as const).map((status, index, lane) => (
              <span key={status} className="workflow-step">
                <StatusBadge status={status} short />
                {index < lane.length - 1 && (
                  <span className="workflow-arrow" aria-hidden="true">
                    →
                  </span>
                )}
              </span>
            ))}
            <span className="workflow-branch-note">jika laporan ditolak</span>
          </div>
        </div>

        {notice && (
          <div className="notice-banner" role="status">
            <span>{notice}</span>
            <button
              type="button"
              className="notice-dismiss"
              onClick={() => setNotice(null)}
              aria-label="Tutup pemberitahuan"
            >
              ×
            </button>
          </div>
        )}

        <section className="search-panel" aria-label="Filter barang admin">
          <SearchBar
            value={keyword}
            onChange={(value) => {
              setKeyword(value);
              setPage(1);
            }}
            placeholder="Cari nama, deskripsi, atau tag..."
            className="search-main-row"
            showClearButton
          >
            <select
              className="select-field"
              value={statusFilter}
              onChange={(event) => changeStatusFilter(event.target.value)}
              aria-label="Filter status barang"
            >
              <option value="">Semua Status (Termasuk Arsip)</option>
              {ITEM_STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {ITEM_STATUS_META[status].label}
                </option>
              ))}
            </select>
          </SearchBar>

          <div className="advanced-filters admin-filter-grid">
            <div className="filter-group">
              <label htmlFor="admin-category">Kategori</label>
              <select
                id="admin-category"
                className="select-field"
                value={categoryFilter}
                onChange={(event) => {
                  setCategoryFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Kategori</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="admin-floor">Lantai Tower 2</label>
              <select
                id="admin-floor"
                className="select-field"
                value={floorFilter}
                onChange={(event) => {
                  setFloorFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Lantai</option>
                {Array.from({ length: 11 }, (_, index) => index + 1).map(
                  (floor) => (
                    <option key={floor} value={floor}>
                      Lantai {floor}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="admin-location">Lokasi Mengandung</label>
              <input
                id="admin-location"
                type="text"
                className="input-field"
                value={locationFilter}
                maxLength={160}
                placeholder="Contoh: Koridor"
                onChange={(event) => {
                  setLocationFilter(event.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="filter-group">
              <label htmlFor="admin-from">Ditemukan Dari</label>
              <input
                id="admin-from"
                type="date"
                className="input-field"
                value={dateFrom}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="filter-group">
              <label htmlFor="admin-to">Sampai Tanggal</label>
              <input
                id="admin-to"
                type="date"
                className="input-field"
                value={dateTo}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="filter-group">
              <label htmlFor="admin-sort">Urutkan</label>
              <select
                id="admin-sort"
                className="select-field"
                value={sortBy}
                onChange={(event) => {
                  setSortBy(event.target.value as "" | ItemSortBy);
                  setPage(1);
                }}
              >
                <option value="">Default (terbaru)</option>
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
                <option value="name_asc">Nama A–Z</option>
              </select>
            </div>
          </div>

          {hasFilters && (
            <div className="filter-actions">
              <Button variant="ghost" onClick={resetFilters}>
                Reset Semua Filter
              </Button>
            </div>
          )}
        </section>

        {!isLoading && !errorMsg && (
          <p className="result-count">
            Menampilkan <strong>{items.length}</strong> dari{" "}
            <strong>{pagination.total}</strong> barang
            {statusFilter && (
              <>
                {" "}
                · status{" "}
                <strong>{statusMeta(statusFilter).label}</strong>
              </>
            )}
          </p>
        )}

        {isLoading ? (
          <div className="state-box">Memuat daftar barang...</div>
        ) : errorMsg ? (
          <div className="state-box error" role="alert">
            {errorMsg}
          </div>
        ) : items.length === 0 ? (
          <div className="state-box">
            <p>
              {hasFilters
                ? "Belum ada barang yang sesuai dengan filter."
                : "Belum ada barang tercatat."}
            </p>
            <Button
              variant="primary"
              onClick={
                hasFilters
                  ? resetFilters
                  : () => navigate("/admin/items/new")
              }
            >
              {hasFilters ? "Reset Filter" : "+ Tambah Barang Pertama"}
            </Button>
          </div>
        ) : (
          <>
            <div className="admin-table-wrap">
              <table className="admin-table admin-items-table">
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
                    const actions = statusActions(item.status);
                    const thumbSrc = resolveImageUrl(item.image_url);
                    const meta = statusMeta(item.status);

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
                          {item.tags.length > 0 && (
                            <div className="item-tag-row">
                              {item.tags.slice(0, 3).map((tag) => (
                                <span key={tag} className="item-tag">
                                  #{tag}
                                </span>
                              ))}
                              {item.tags.length > 3 && (
                                <span className="muted-text">
                                  +{item.tags.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td>
                          <div>
                            {item.found_location}
                            {item.floor ? ` (Lt. ${item.floor})` : ""}
                          </div>
                          <div className="muted-text">
                            {formatDate(item.found_at)}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={item.status} />
                          <div className="status-next-step">
                            {nextStepLabel(item.status)}
                          </div>
                          <div className="muted-text status-description">
                            {meta.description}
                          </div>
                        </td>
                        <td>
                          <div className="admin-row-actions">
                            {actions.canEdit && (
                              <Link
                                to={`/admin/items/${item.id}/edit`}
                                className="btn-secondary btn-sm"
                              >
                                Edit
                              </Link>
                            )}
                            {actions.canVerify && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openVerify(item)}
                              >
                                Verifikasi
                              </Button>
                            )}
                            {actions.canClaim && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openClaim(item)}
                              >
                                Serahkan
                              </Button>
                            )}
                            {actions.canArchive && (
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => {
                                  setArchiveTarget(item);
                                  setActionError(null);
                                }}
                              >
                                Arsipkan
                              </Button>
                            )}
                            {!actions.canEdit &&
                              !actions.canVerify &&
                              !actions.canClaim &&
                              !actions.canArchive && (
                                <span className="muted-text">Hanya lihat</span>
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
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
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
                    setPage((value) =>
                      Math.min(pagination.total_pages, value + 1),
                    )
                  }
                >
                  Berikutnya →
                </Button>
              </nav>
            )}
          </>
        )}
      </main>

      {/* ---------------- Dialog Verifikasi ---------------- */}
      <Modal
        open={Boolean(verifyTarget)}
        title="Verifikasi laporan barang"
        eyebrow="REPORTED → AVAILABLE / REJECTED"
        description={
          verifyTarget
            ? `Periksa data "${verifyTarget.name}" sebelum memutuskan.`
            : undefined
        }
        onClose={() => {
          if (!isSubmitting) setVerifyTarget(null);
        }}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setVerifyTarget(null)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button
              variant={verifyAction === "APPROVE" ? "primary" : "danger"}
              onClick={handleVerify}
              isLoading={isSubmitting}
            >
              {verifyAction === "APPROVE"
                ? "Terima Laporan"
                : "Tolak Laporan"}
            </Button>
          </>
        }
      >
        {verifyTarget && (
          <>
            <div className="modal-item-summary">
              <div>
                <span className="muted-text">Kategori</span>
                <strong>{verifyTarget.category}</strong>
              </div>
              <div>
                <span className="muted-text">Lokasi</span>
                <strong>
                  {verifyTarget.found_location}
                  {verifyTarget.floor ? ` (Lt. ${verifyTarget.floor})` : ""}
                </strong>
              </div>
              <div>
                <span className="muted-text">Ditemukan</span>
                <strong>{formatDate(verifyTarget.found_at)}</strong>
              </div>
            </div>

            <fieldset className="decision-group">
              <legend>Keputusan</legend>
              <label
                className={`decision-card ${
                  verifyAction === "APPROVE" ? "is-selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="verify-action"
                  value="APPROVE"
                  checked={verifyAction === "APPROVE"}
                  onChange={() => setVerifyAction("APPROVE")}
                  disabled={isSubmitting}
                />
                <span>
                  <strong>Terima laporan</strong>
                  <small>
                    Status menjadi <b>Belum Diambil</b> dan barang tampil di
                    katalog publik.
                  </small>
                </span>
              </label>
              <label
                className={`decision-card ${
                  verifyAction === "REJECT" ? "is-selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="verify-action"
                  value="REJECT"
                  checked={verifyAction === "REJECT"}
                  onChange={() => setVerifyAction("REJECT")}
                  disabled={isSubmitting}
                />
                <span>
                  <strong>Tolak laporan</strong>
                  <small>
                    Status menjadi <b>Ditolak</b> dan tidak tampil di katalog
                    publik.
                  </small>
                </span>
              </label>
            </fieldset>

            <div className="ui-field">
              <label htmlFor="verify-note" className="ui-field-label">
                Catatan Verifikasi (Opsional)
              </label>
              <textarea
                id="verify-note"
                className="input-field input-full textarea-field"
                rows={3}
                maxLength={1000}
                value={verifyNote}
                onChange={(event) => setVerifyNote(event.target.value)}
                placeholder="Contoh: Barang sesuai laporan petugas."
                disabled={isSubmitting}
              />
              <span className="ui-field-helper">
                {verifyNote.length}/1000 karakter. Catatan hanya untuk internal.
              </span>
            </div>

            {actionError && (
              <div className="state-box error" role="alert">
                {actionError}
              </div>
            )}
          </>
        )}
      </Modal>

      {/* ---------------- Dialog Serah-terima ---------------- */}
      <Modal
        open={Boolean(claimTarget)}
        title="Catat serah-terima barang"
        eyebrow="AVAILABLE → RETURNED"
        description={
          claimTarget
            ? `"${claimTarget.name}" akan ditandai sudah diserahkan kepada pemilik.`
            : undefined
        }
        onClose={() => {
          if (!isSubmitting) setClaimTarget(null);
        }}
        size="lg"
      >
        {claimTarget && (
          <form className="claim-form" onSubmit={handleClaim}>
            <div className="modal-item-summary">
              <div>
                <span className="muted-text">Kategori</span>
                <strong>{claimTarget.category}</strong>
              </div>
              <div>
                <span className="muted-text">Lokasi</span>
                <strong>
                  {claimTarget.found_location}
                  {claimTarget.floor ? ` (Lt. ${claimTarget.floor})` : ""}
                </strong>
              </div>
              <div>
                <span className="muted-text">Ditemukan</span>
                <strong>{formatDate(claimTarget.found_at)}</strong>
              </div>
            </div>

            <div className="claim-grid">
              <Input
                label="Nama Pemilik"
                value={claimForm.claimant_name}
                onChange={(event) =>
                  setClaimForm((form) => ({
                    ...form,
                    claimant_name: event.target.value,
                  }))
                }
                maxLength={120}
                placeholder="Nama lengkap penerima"
                required
                disabled={isSubmitting}
              />
              <Input
                label="NRP / Kontak"
                value={claimForm.claimant_contact}
                onChange={(event) =>
                  setClaimForm((form) => ({
                    ...form,
                    claimant_contact: event.target.value,
                  }))
                }
                maxLength={120}
                placeholder="NRP atau nomor yang bisa dihubungi"
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="ui-field">
              <label htmlFor="claim-proof" className="ui-field-label">
                Ciri Barang yang Diverifikasi{" "}
                <span className="ui-field-required">*</span>
              </label>
              <textarea
                id="claim-proof"
                className="input-field input-full textarea-field"
                rows={3}
                maxLength={1000}
                value={claimForm.proof_description}
                onChange={(event) =>
                  setClaimForm((form) => ({
                    ...form,
                    proof_description: event.target.value,
                  }))
                }
                placeholder="Contoh: Ada stiker biru di bagian bawah dan nama tertulis di tutup."
                required
                disabled={isSubmitting}
              />
              <span className="ui-field-helper">
                {claimForm.proof_description.length}/1000 karakter.
              </span>
            </div>

            <p className="privacy-note">
              Data identitas dan ciri barang disimpan untuk keperluan internal.
              Jangan meminta atau mengunggah foto kartu identitas.
            </p>

            {actionError && (
              <div className="state-box error" role="alert">
                {actionError}
              </div>
            )}

            <div className="modal-footer modal-footer-inline">
              <Button
                variant="secondary"
                onClick={() => setClaimTarget(null)}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button type="submit" variant="primary" isLoading={isSubmitting}>
                Tandai Sudah Diambil
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ---------------- Dialog Arsip ---------------- */}
      <Modal
        open={Boolean(archiveTarget)}
        title="Arsipkan barang?"
        eyebrow="RETURNED / REJECTED → ARCHIVED"
        description={
          archiveTarget
            ? `"${archiveTarget.name}" akan dipindahkan ke arsip.`
            : undefined
        }
        onClose={() => {
          if (!isSubmitting) setArchiveTarget(null);
        }}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setArchiveTarget(null)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={handleArchive}
              isLoading={isSubmitting}
            >
              Ya, Arsipkan
            </Button>
          </>
        }
      >
        <p>
          Barang yang diarsipkan tidak lagi tampil di katalog publik dan tidak
          dapat diedit. Data tetap tersimpan untuk dokumentasi internal.
        </p>
        {actionError && (
          <div className="state-box error" role="alert">
            {actionError}
          </div>
        )}
      </Modal>
    </div>
  );
}
