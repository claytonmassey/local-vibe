import { preparePostImage } from "@/lib/prepare-post-image";

type UploadProgress = (percent: number) => void;

export async function uploadDraftImageFile(draftId: string, file: File, onProgress?: UploadProgress) {
  onProgress?.(2);
  const prepared = await preparePostImage(file);
  onProgress?.(8);
  const bytes = new Uint8Array(await prepared.arrayBuffer());
  const started = await sendJson<{ uploadId: string; chunkSize: number; chunkCount: number }>(
    `/api/v1/drafts/${draftId}/image/uploads`,
    { bytes: bytes.length },
  );
  for (let index = 0; index < started.chunkCount; index += 1) {
    const start = index * started.chunkSize;
    const chunk = bytes.subarray(start, Math.min(bytes.length, start + started.chunkSize));
    await sendJson(`/api/v1/drafts/${draftId}/image/uploads/${started.uploadId}/chunks`, {
      index,
      data: bytesToBase64(chunk),
    });
    onProgress?.(8 + Math.round(((index + 1) / started.chunkCount) * 84));
  }
  const saved = await sendJson<{ id: string; imageUrl: string | null; updatedAt?: string }>(
    `/api/v1/drafts/${draftId}/image/uploads/${started.uploadId}/finish`,
    {},
  );
  if (!saved.imageUrl) throw new Error("The image could not be saved.");
  onProgress?.(100);
  return { prepared, saved };
}

async function sendJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "The image could not be saved.");
  return data as T;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
}
