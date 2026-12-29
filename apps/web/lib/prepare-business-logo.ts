import { preparePostImage } from "./prepare-post-image";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_EDGE = 512;

export async function prepareBusinessLogo(file: File): Promise<File> {
  const prepared = await preparePostImage(file);
  const bitmap = await createImageBitmap(prepared);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height, 1));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This logo could not be prepared for upload.");
    context.drawImage(bitmap, 0, 0, width, height);
    const keepPng = prepared.type === "image/png" || prepared.type === "image/webp" || prepared.type === "image/gif";
    const blob = await canvasToBlob(canvas, keepPng ? "image/png" : "image/jpeg", 0.9);
    if (blob.size > MAX_LOGO_BYTES) throw new Error("Choose a logo under 2 MB.");
    const ext = blob.type === "image/png" ? "png" : "jpg";
    return new File([blob], `logo.${ext}`, { type: blob.type });
  } finally {
    bitmap.close();
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("This logo could not be prepared for upload."));
      else resolve(blob);
    }, type, quality);
  });
}
