// =====================================================================
// pages/AdminItemForm.tsx
// Halaman Form Tambah (/admin/items/new) & Edit Barang (/admin/items/:id/edit).
// Mengirim multipart/form-data sesuai kontrak API (POST / PATCH).
// =====================================================================
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AdminNavbar, Button, Input } from "../components";
import { CATEGORIES } from "../data/mockItems";
import { ApiError, resolveImageUrl } from "../services/api";
import {
  createItem,
  getAdminItemById,
  getCategories,
  updateItem,
} from "../services/itemService";
import type { PublicItem } from "../types";

const FLOORS = Array.from({ length: 11 }, (_, idx) => idx + 1);
const NEW_CATEGORY = "__new_category__".padEnd(81, "_"); // Di luar batas nama kategori API.
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export default function AdminItemForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [categories, setCategories] = useState<string[]>(CATEGORIES);
  const [originalItem, setOriginalItem] = useState<PublicItem | null>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [foundLocation, setFoundLocation] = useState("");
  const [floor, setFloor] = useState("");
  const [foundAt, setFoundAt] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("AVAILABLE");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const categoryOptions = Array.from(new Set([
    ...categories,
    ...(originalItem ? [originalItem.category] : []),
  ]));

  const [isFetching, setIsFetching] = useState(isEdit);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getCategories(controller.signal).then((list) => {
      if (!controller.signal.aborted) setCategories(list);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(resolveImageUrl(originalItem?.image_url));
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile, originalItem]);

  useEffect(() => {
    if (!isEdit || !id) return;

    const controller = new AbortController();
    let isMounted = true;

    async function loadItem() {
      setIsFetching(true);
      setLoadError(null);
      setErrorMsg(null);
      setOriginalItem(null);
      setPhotoFile(null);
      setPhotoError(null);
      setIsNewCategory(false);
      try {
        const item = await getAdminItemById(id!, controller.signal);
        if (!isMounted) return;
        if (item.status === "ARCHIVED") {
          setLoadError("Barang yang sudah diarsipkan tidak dapat diedit.");
          return;
        }
        setOriginalItem(item);
        setName(item.name);
        setCategory(item.category);
        setFoundLocation(item.found_location);
        setFloor(item.floor !== null ? String(item.floor) : "");
        setFoundAt(item.found_at);
        setDescription(item.description);
        setStatus(item.status);
      } catch (err) {
        if (!isMounted || controller.signal.aborted || (err as Error).name === "AbortError") return;
        if (err instanceof ApiError && err.status === 401) {
          navigate("/admin/login", { replace: true });
          return;
        }
        if (isMounted) {
          setLoadError(
            err instanceof Error ? err.message : "Gagal memuat data barang.",
          );
        }
      } finally {
        if (isMounted) setIsFetching(false);
      }
    }

    loadItem();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [id, isEdit, navigate]);

  const clearPhoto = () => {
    if (photoInput.current) photoInput.current.value = "";
    setPhotoFile(null);
    setPhotoError(null);
  };

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    // Hapus pilihan sebelumnya agar file lama tidak terkirim tanpa disadari.
    setPhotoFile(null);
    setPhotoError(null);
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setPhotoError("Format foto harus JPEG, PNG, atau WebP.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_BYTES || file.size === 0) {
      setPhotoError("Foto harus berisi data dan berukuran maksimal 5 MiB.");
      e.target.value = "";
      return;
    }

    setErrorMsg(null);
    setPhotoFile(file);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (
      isSubmitting || photoError || isFetching ||
      (isEdit && (!originalItem || originalItem.id !== id || originalItem.status === "ARCHIVED"))
    ) return;
    setErrorMsg(null);

    if (!name.trim() || !category.trim() || !foundLocation.trim() || !foundAt) {
      setErrorMsg("Nama, kategori, lokasi temuan, dan tanggal wajib diisi.");
      return;
    }

    if (isEdit && originalItem?.floor != null && !floor) {
      setErrorMsg("Lantai barang yang sudah ditentukan tidak boleh dikosongkan.");
      return;
    }

    if (!isEdit && (!floor || !photoFile)) {
      setErrorMsg("Lantai dan foto barang wajib diisi saat menambah barang.");
      return;
    }

    setIsSubmitting(true);
    try {
      const form = new FormData();

      if (!isEdit) {
        form.set("name", name.trim());
        form.set("category", category.trim());
        form.set("found_location", foundLocation.trim());
        form.set("floor", floor);
        form.set("found_at", foundAt);
        if (description.trim()) {
          form.set("description", description.trim());
        }
        if (photoFile) {
          form.set("photo", photoFile);
        }
        await createItem(form);
      } else if (originalItem) {
        if (name.trim() !== originalItem.name) {
          form.set("name", name.trim());
        }
        if (category.trim() !== originalItem.category) {
          form.set("category", category.trim());
        }
        if (foundLocation.trim() !== originalItem.found_location) {
          form.set("found_location", foundLocation.trim());
        }
        const origFloor =
          originalItem.floor !== null ? String(originalItem.floor) : "";
        if (floor && floor !== origFloor) {
          form.set("floor", floor);
        }
        if (foundAt !== originalItem.found_at) {
          form.set("found_at", foundAt);
        }
        if (description.trim() !== originalItem.description) {
          form.set("description", description.trim());
        }
        if (status !== originalItem.status) {
          form.set("status", status);
        }
        if (photoFile) {
          form.set("photo", photoFile);
        }

        if (Array.from(form.keys()).length === 0) {
          navigate("/admin/items");
          return;
        }

        await updateItem(originalItem.id, form);
      }

      navigate("/admin/items");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/admin/login", { replace: true });
        return;
      }
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan data barang.",
      );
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
            <h1>{isEdit ? "Edit Barang Temuan" : "Tambah Barang Temuan"}</h1>
            <p className="muted-text">
              {isEdit
                ? "Perbarui informasi barang atau status pengambilan."
                : "Catat barang temuan baru lengkap dengan foto."}
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate("/admin/items")}>
            ← Kembali
          </Button>
        </div>

        {isFetching ? (
          <div className="state-box">Memuat data barang...</div>
        ) : isEdit && (loadError || !originalItem || originalItem.id !== id) ? (
          <div className="state-box error" role="alert">
            <p>{loadError ?? "Barang tidak ditemukan."}</p>
            <Button variant="secondary" onClick={() => navigate("/admin/items")}>
              Kembali ke Kelola Barang
            </Button>
          </div>
        ) : (
          <section className="form-window">
            <div className="item-window-bar">
              <span className="window-dots-sm" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="window-title">
                {isEdit ? "FORM EDIT BARANG" : "FORM TAMBAH BARANG"}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="admin-form-body">
              {errorMsg && (
                <div className="state-box error" role="alert">
                  {errorMsg}
                </div>
              )}

              <div className="admin-form-grid">
                <Input
                  label="Nama Barang"
                  type="text"
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Tumbler hitam"
                  required
                />

                <div className="ui-field">
                  <label htmlFor="item-category" className="ui-field-label">
                    Kategori <span className="ui-field-required">*</span>
                  </label>
                  <select
                    id="item-category"
                    className="select-field input-full"
                    value={isNewCategory ? NEW_CATEGORY : category}
                    onChange={(e) => {
                      const value = e.target.value;
                      setIsNewCategory(value === NEW_CATEGORY);
                      setCategory(value === NEW_CATEGORY ? "" : value);
                    }}
                    required
                  >
                    <option value="">Pilih kategori...</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                    <option value={NEW_CATEGORY}>+ Kategori baru</option>
                  </select>
                  {isNewCategory && (
                    <Input
                      label="Nama kategori baru"
                      maxLength={80}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="Contoh: Perlengkapan olahraga"
                      required
                    />
                  )}
                </div>

                <Input
                  label="Lokasi Ditemukan"
                  type="text"
                  maxLength={160}
                  value={foundLocation}
                  onChange={(e) => setFoundLocation(e.target.value)}
                  placeholder="Contoh: Ruang Kelas 702 / Koridor"
                  required
                />

                <div className="ui-field">
                  <label htmlFor="item-floor" className="ui-field-label">
                    Lantai Tower 2{" "}
                    {!isEdit && <span className="ui-field-required">*</span>}
                  </label>
                  <select
                    id="item-floor"
                    className="select-field input-full"
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    required={!isEdit || originalItem?.floor != null}
                  >
                    {(!isEdit || originalItem?.floor == null) && (
                      <option value="">{isEdit ? "Tidak ditentukan" : "Pilih lantai..."}</option>
                    )}
                    {FLOORS.map((fl) => (
                      <option key={fl} value={String(fl)}>
                        Lantai {fl}
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  label="Tanggal Ditemukan"
                  type="date"
                  value={foundAt}
                  onChange={(e) => setFoundAt(e.target.value)}
                  required
                />

                {isEdit && (
                  <div className="ui-field">
                    <label htmlFor="item-status" className="ui-field-label">
                      Status Barang
                    </label>
                    <select
                      id="item-status"
                      className="select-field input-full"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      disabled={originalItem?.status === "ARCHIVED"}
                    >
                      <option value="AVAILABLE">Belum Diambil</option>
                      <option value="RETURNED">Sudah Diambil</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="ui-field">
                <label htmlFor="item-desc" className="ui-field-label">
                  Deskripsi / Ciri Barang (Opsional)
                </label>
                <textarea
                  id="item-desc"
                  className="input-field input-full textarea-field"
                  rows={3}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Warna, merek, stiker, atau kondisi barang..."
                />
              </div>

              <div className="ui-field">
                <label htmlFor="item-photo" className="ui-field-label">
                  Foto Barang{" "}
                  {!isEdit && <span className="ui-field-required">*</span>}
                </label>
                <input
                  id="item-photo"
                  ref={photoInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="input-field input-full"
                  onChange={handlePhotoChange}
                  required={!isEdit}
                />
                <span className="ui-field-helper">
                  Format JPEG, PNG, atau WebP (maks. 5 MiB).
                  {isEdit && " Kosongkan jika tidak ingin mengganti foto."}
                </span>
                {photoError && <div className="state-box error" role="alert">{photoError}</div>}
                {(photoFile || photoError) && (
                  <Button variant="secondary" onClick={clearPhoto}>
                    {isEdit ? "Batalkan penggantian foto" : "Hapus pilihan foto"}
                  </Button>
                )}
              </div>

              {photoPreview && (
                <div className="photo-preview-box">
                  <img
                    src={photoPreview}
                    alt="Pratinjau foto barang"
                    className="photo-preview-img"
                  />
                </div>
              )}

              <div className="form-actions">
                <Button
                  variant="secondary"
                  onClick={() => navigate("/admin/items")}
                  disabled={isSubmitting}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSubmitting}
                  disabled={Boolean(photoError) || (isEdit && (!originalItem || originalItem.status === "ARCHIVED"))}
                >
                  {isEdit ? "Simpan Perubahan" : "Simpan Barang"}
                </Button>
              </div>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
