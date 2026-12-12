// =====================================================================
// components/SearchBar.tsx
// Komponen search bar reusable untuk pencarian barang di Beranda,
// Katalog, maupun halaman Admin.
// =====================================================================
import type { FormEvent, ReactNode } from "react";
import Button from "./Button";

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  buttonLabel?: string;
  showButton?: boolean;
  showClearButton?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  onClear,
  placeholder = "Cari nama barang, merek, atau ciri-ciri...",
  ariaLabel = "Kata kunci pencarian",
  buttonLabel = "Cari Barang",
  showButton = Boolean(onSubmit),
  showClearButton = false,
  className = "",
  children,
}: SearchBarProps) {
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit?.(value);
  };

  const handleClear = () => {
    onChange("");
    onClear?.();
  };

  const content = (
    <>
      <input
        type="text"
        className="input-field"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
      />
      {showClearButton && value.trim().length > 0 && (
        <Button variant="ghost" onClick={handleClear} aria-label="Hapus pencarian">
          Hapus
        </Button>
      )}
      {children}
      {showButton && (
        <Button type="submit" variant="primary">
          {buttonLabel}
        </Button>
      )}
    </>
  );

  if (onSubmit) {
    return (
      <form
        onSubmit={handleSubmit}
        className={`search-bar-row ${className}`.trim()}
      >
        {content}
      </form>
    );
  }

  return <div className={`search-bar-row ${className}`.trim()}>{content}</div>;
}

export default SearchBar;
