// =====================================================================
// components/StatusBadge.tsx
// Badge status barang sesuai lima status API Contract v2.0.
// =====================================================================
import { statusMeta } from "../data/itemStatus";

export interface StatusBadgeProps {
  status: string;
  /** Tampilkan label lengkap (default) atau label pendek. */
  short?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  short = false,
  className = "",
}: StatusBadgeProps) {
  const meta = statusMeta(status);
  return (
    <span
      className={`badge-status ${meta.className} ${className}`.trim()}
      title={meta.description}
    >
      {short ? meta.shortLabel : meta.label}
    </span>
  );
}

export default StatusBadge;
