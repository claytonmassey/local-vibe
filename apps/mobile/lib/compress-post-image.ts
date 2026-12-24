export const MAX_UPLOAD_IMAGE_BYTES = 24 * 1024 * 1024;

export type CompressibleImage = {
  uri: string;
  mime: string;
  name: string;
  size: number;
  base64?: string | null;
};

export async function compressPickedImage(image: CompressibleImage): Promise<CompressibleImage> {
  const bytes = await imageBytes(image);
  if (bytes.length < 32) throw new Error("Choose a photo.");
  if (bytes.length > MAX_UPLOAD_IMAGE_BYTES) throw new Error("Choose a photo under 24 MB.");
  const mime = mimeFromBytes(bytes, image.mime);
  if (!isSupportedImage(bytes)) {
    throw new Error("This photo could not be prepared for upload. Try a JPEG or PNG photo.");
  }
  return {
    ...image,
    uri: image.uri.startsWith("data:") ? image.uri : image.uri,
    mime,
    name: image.name,
    size: bytes.length,
    base64: image.base64 || bytesToBase64(bytes),
  };
}

export async function imageBytes(image: CompressibleImage) {
  if (image.base64) return base64ToBytes(image.base64);
  const response = await fetch(image.uri);
  if (!response.ok) throw new Error("The image could not be read.");
  return new Uint8Array(await response.arrayBuffer());
}

export function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
}

function isSupportedImage(bytes: Uint8Array) {
  return isJpeg(bytes) || isPng(bytes) || isGif(bytes) || isWebp(bytes) || isAvif(bytes);
}

function isJpeg(bytes: Uint8Array) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function isPng(bytes: Uint8Array) {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function isGif(bytes: Uint8Array) {
  return bytes.length > 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
}

function isWebp(bytes: Uint8Array) {
  return bytes.length > 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
}

function isAvif(bytes: Uint8Array) {
  return bytes.length > 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
}

function mimeFromBytes(bytes: Uint8Array, fallback: string) {
  if (isJpeg(bytes)) return "image/jpeg";
  if (isPng(bytes)) return "image/png";
  if (isGif(bytes)) return "image/gif";
  if (isWebp(bytes)) return "image/webp";
  if (isAvif(bytes)) return "image/avif";
  return fallback;
}

function base64ToBytes(value: string) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
