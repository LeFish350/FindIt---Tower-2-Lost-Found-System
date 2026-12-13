// =====================================================================
// data/mockImage.ts
// Foto untuk mode mock disimpan sebagai data URL, bukan blob URL.
// Blob URL hanya valid selama sesi halaman dan menyebabkan foto gagal
// dimuat setelah reload. Data URL juga ikut tersimpan di sessionStorage.
// Foto diperkecil dulu agar tidak melebihi kuota penyimpanan browser.
// =====================================================================

const MAX_MOCK_IMAGE_DIMENSION = 1280;
const MOCK_IMAGE_QUALITY = 0.82;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Gagal membaca berkas foto."));
    reader.readAsDataURL(file);
  });
}

export async function mockImageUrl(file: File): Promise<string> {
  if (
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return readFileAsDataUrl(file);
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_MOCK_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D tidak tersedia.");

    // Latar putih agar PNG transparan tetap wajar saat dikonversi ke JPEG.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    return canvas.toDataURL("image/jpeg", MOCK_IMAGE_QUALITY);
  } catch {
    return readFileAsDataUrl(file);
  }
}
