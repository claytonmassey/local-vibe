const MAX_UPLOAD_IMAGE_BYTES = 24 * 1024 * 1024;
const SUPPORTED = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "image/avif"]);

export async function preparePostImage(file: File): Promise<File> {
  if (file.size < 32) throw new Error("Choose a photo.");
  if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error("Choose a photo under 24 MB.");
  }
  if (!file.type.startsWith("image/") && file.type !== "") {
    throw new Error("Choose a photo.");
  }
  if (SUPPORTED.has(file.type) || file.type === "") return file;
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, bitmap.width);
    canvas.height = Math.max(1, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This photo could not be prepared for upload.");
    context.drawImage(bitmap, 0, 0);
    const blob = await canvasToJpeg(canvas, 0.9);
    if (blob.size > MAX_UPLOAD_IMAGE_BYTES) {
      throw new Error("Choose a photo under 24 MB.");
    }
    return new File([blob], jpegName(file.name), { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("This photo could not be prepared for upload."));
      else resolve(blob);
    }, "image/jpeg", quality);
  });
}

function jpegName(name: string) {
  return `${name.replace(/\.[^.]+$/, "") || "post"}.jpg`;
}
