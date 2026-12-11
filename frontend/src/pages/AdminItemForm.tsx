// =====================================================================
// pages/AdminItemForm.tsx
// Halaman Form Tambah (/admin/items/new) & Edit Barang (/admin/items/:id/edit).
// Mengirim multipart/form-data sesuai kontrak API (POST / PATCH).
// =====================================================================
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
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
  const [category, setCategory] = useState(CATEGORIES[0] ?? "");
  const [foundLocation, setFoundLocation] = useState("");
  const [floor, setFloor] = useState("1");
  const [foundAt, setFoundAt] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("AVAILABLE");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");

  const [isFetching, setIsFetching] = useState(isEdit);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getCategories(controller.signal).then((list) => setCategories(list));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isEdit || !id) return;

    const controller = new AbortController();
    let isMounted = true;

    async function loadItem() {
      setIsFetching(true);
      setErrorMsg(null);
      try {
        const item = await getAdminItemById(id!, controller.signal);
        if (!isMounted) return;
        if (item.status === "ARCHIVED") {
          setErrorMsg("Barang yang sudah diarsipkan tidak dapat diedit.");
        }
        setOriginalItem(item);
        setName(item.name);
        setCategory(item.category);
        setFoundLocation(item.found_location);
        setFloor(item.floor !== null ? String(item.floor) : "");
        setFoundAt(item.found_at);
        setDescription(item.description);
        setStatus(item.status);
        setPhotoPreview(resolveImageUrl(item.image_url));
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        if (err instanceof ApiError && err.status === 401) {
          navigate("/admin/login", { replace: true });
          return;
        }
        if (isMounted) {
          setErrorMsg(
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

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setPhotoFile(null);
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorMsg("Format foto harus JPEG, PNG, atau WebP.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setErrorMsg("Ukuran foto maksimal 5 MiB.");
      e.target.value = "";
      return;
    }

    setErrorMsg(null);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim() || !category.trim() || !foundLocation.trim() || !foundAt) {
      setErrorMsg("Nama, kategori, lokasi temuan, dan tanggal wajib diisi.");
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
                  <input
                    id="item-category"
                    list="category-options"
                    className="input-field input-full"
                    maxLength={80}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Pilih atau ketik kategori"
                    required
                  />
                  <datalist id="category-options">
                    {categories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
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
                    required={!isEdit}
                  >
                    {isEdit && <option value="">Tidak ditentukan</option>}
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
                  disabled={originalItem?.status === "ARCHIVED"}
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
