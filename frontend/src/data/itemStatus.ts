// =====================================================================
// data/itemStatus.ts
// Metadata status barang sesuai API Contract v2.0:
// REPORTED → AVAILABLE / REJECTED, AVAILABLE → RETURNED,
// RETURNED / REJECTED → ARCHIVED.
// =====================================================================
import type { ItemStatus } from "../types";

export interface ItemStatusMeta {
  label: string;
  shortLabel: string;
  description: string;
  /** Class badge yang dipakai di tabel & kartu. */
  className: string;
}

export const ITEM_STATUS_ORDER: ItemStatus[] = [
  "REPORTED",
  "AVAILABLE",
  "REJECTED",
  "RETURNED",
  "ARCHIVED",
];

export const ITEM_STATUS_META: Record<ItemStatus, ItemStatusMeta> = {
  REPORTED: {
    label: "Menunggu Verifikasi",
    shortLabel: "Menunggu",
    description: "Barang baru dicatat dan belum tampil di katalog publik.",
    className: "status-reported",
  },
  AVAILABLE: {
    label: "Belum Diambil",
    shortLabel: "Tersedia",
    description: "Laporan disetujui, tampil di katalog, dan siap diserahkan.",
    className: "status-available",
  },
  REJECTED: {
    label: "Ditolak",
    shortLabel: "Ditolak",
    description: "Laporan ditolak dan tidak tampil di katalog publik.",
    className: "status-rejected",
  },
  RETURNED: {
    label: "Sudah Diambil",
    shortLabel: "Diambil",
    description: "Barang sudah diserahkan kepada pemilik.",
    className: "status-returned",
  },
  ARCHIVED: {
    label: "Diarsipkan",
    shortLabel: "Arsip",
    description: "Disimpan untuk dokumentasi internal, tidak tampil publik.",
    className: "status-archived",
  },
};

export function statusMeta(status: string): ItemStatusMeta {
  return (
    ITEM_STATUS_META[status as ItemStatus] ?? {
      label: status,
      shortLabel: status,
      description: "Status tidak dikenal.",
      className: "status-unknown",
    }
  );
}

export function canEditStatus(status: string): boolean {
  return status === "REPORTED" || status === "AVAILABLE";
}

/** Aksi yang tersedia untuk sebuah status (dipakai tabel admin). */
export function statusActions(status: string): {
  canEdit: boolean;
  canVerify: boolean;
  canClaim: boolean;
  canArchive: boolean;
} {
  return {
    canEdit: canEditStatus(status),
    canVerify: status === "REPORTED",
    canClaim: status === "AVAILABLE",
    canArchive: status === "RETURNED" || status === "REJECTED",
  };
}

export const ACTIVITY_LABELS: Record<string, string> = {
  ITEM_CREATED: "Barang dicatat",
  ITEM_UPDATED: "Data barang diperbarui",
  ITEM_VERIFIED: "Laporan disetujui",
  ITEM_REJECTED: "Laporan ditolak",
  ITEM_RETURNED: "Barang diserahkan",
  ITEM_ARCHIVED: "Barang diarsipkan",
  ITEM_IMPORTED: "Impor data historis",
  ITEM_CLAIMED: "Barang diserahkan",
};

export function activityLabel(action: string): string {
  if (ACTIVITY_LABELS[action]) return ACTIVITY_LABELS[action];
  const text = action.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
