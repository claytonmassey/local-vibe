import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DRAFT_IMAGE_CHUNK_BYTES, MAX_DRAFT_IMAGE_BYTES } from "@marketmap/contracts";
import { getPool, hasDatabase } from "./accounts";
import { ApiError } from "./errors";

const UPLOADS = path.join(process.cwd(), "data", "draft-image-uploads");
const UPLOAD_TTL_MS = 60 * 60 * 1000;

type UploadSession = {
  id: string;
  draftId: string;
  expectedBytes: number;
  chunkSize: number;
  chunkCount: number;
  createdAt: number;
};

const globalUploads = globalThis as unknown as { __posterniaDraftImageUploadTable?: Promise<void> };

export function draftImageChunkCount(bytes: number) {
  return Math.max(1, Math.ceil(bytes / DRAFT_IMAGE_CHUNK_BYTES));
}

export async function startDraftImageUpload(draftId: string, expectedBytes: number) {
  if (!/^[\w-]+$/.test(draftId)) throw new ApiError(404, "not_found", "That draft is not on this account.");
  if (expectedBytes < 32 || expectedBytes > MAX_DRAFT_IMAGE_BYTES) {
    throw new ApiError(422, "invalid_image", "Choose a JPG, PNG, WEBP, GIF, or AVIF image under 24 MB.");
  }
  await cleanupExpiredUploads();
  const session: UploadSession = {
    id: crypto.randomUUID(),
    draftId,
    expectedBytes,
    chunkSize: DRAFT_IMAGE_CHUNK_BYTES,
    chunkCount: draftImageChunkCount(expectedBytes),
    createdAt: Date.now(),
  };
  if (hasDatabase()) await writeDatabaseSession(session);
  else await writeDiskSession(session);
  return { uploadId: session.id, chunkSize: session.chunkSize, chunkCount: session.chunkCount };
}

export async function saveDraftImageChunk(draftId: string, uploadId: string, index: number, data: string) {
  const session = await readSession(draftId, uploadId);
  if (index < 0 || index >= session.chunkCount) {
    throw new ApiError(422, "invalid_image", "That photo upload chunk is out of range.");
  }
  const bytes = Buffer.from(data.replace(/\s/g, ""), "base64");
  if (bytes.length < 1 || bytes.length > session.chunkSize) {
    throw new ApiError(422, "invalid_image", "That photo upload chunk is invalid.");
  }
  if (index < session.chunkCount - 1 && bytes.length !== session.chunkSize) {
    throw new ApiError(422, "invalid_image", "That photo upload chunk is invalid.");
  }
  if (hasDatabase()) await writeDatabaseChunk(uploadId, index, bytes);
  else await writeDiskChunk(uploadId, index, bytes);
  return { received: index + 1, chunkCount: session.chunkCount };
}

export async function finishDraftImageUpload(draftId: string, uploadId: string) {
  const session = await readSession(draftId, uploadId);
  const parts: Buffer[] = [];
  for (let index = 0; index < session.chunkCount; index += 1) {
    const chunk = await readChunk(uploadId, index);
    if (!chunk) throw new ApiError(422, "invalid_image", "The photo upload did not finish. Try again.");
    parts.push(chunk);
  }
  const bytes = Buffer.concat(parts);
  if (bytes.length !== session.expectedBytes) {
    throw new ApiError(422, "invalid_image", "The photo upload did not finish. Try again.");
  }
  await removeUpload(uploadId);
  return bytes;
}

async function readSession(draftId: string, uploadId: string): Promise<UploadSession> {
  if (!/^[\w-]+$/.test(draftId) || !/^[\w-]+$/.test(uploadId)) {
    throw new ApiError(404, "not_found", "That photo upload is no longer available.");
  }
  const session = hasDatabase() ? await readDatabaseSession(uploadId) : await readDiskSession(uploadId);
  if (!session || session.draftId !== draftId) {
    throw new ApiError(404, "not_found", "That photo upload is no longer available.");
  }
  if (Date.now() - session.createdAt > UPLOAD_TTL_MS) {
    await removeUpload(uploadId);
    throw new ApiError(404, "not_found", "That photo upload expired. Try again.");
  }
  return session;
}

async function cleanupExpiredUploads() {
  const cutoff = Date.now() - UPLOAD_TTL_MS;
  if (hasDatabase()) {
    const db = getPool();
    if (db) {
      await ensureUploadTables();
      await db.query(`delete from public.draft_image_uploads where created_at < to_timestamp($1 / 1000.0)`, [cutoff]).catch(() => undefined);
    }
    return;
  }
  try {
    const ids = await readdir(UPLOADS);
    for (const id of ids) {
      const session = await readDiskSession(id);
      if (!session || session.createdAt < cutoff) await rm(path.join(UPLOADS, id), { recursive: true, force: true });
    }
  } catch {
    // The upload folder is created on the first chunked upload.
  }
}

async function writeDiskSession(session: UploadSession) {
  const dir = uploadDir(session.id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "session.json"), JSON.stringify(session));
}

async function readDiskSession(uploadId: string): Promise<UploadSession | null> {
  try {
    const raw = await readFile(path.join(uploadDir(uploadId), "session.json"), "utf8");
    const session = JSON.parse(raw) as UploadSession;
    return session?.id === uploadId ? session : null;
  } catch {
    return null;
  }
}

async function writeDiskChunk(uploadId: string, index: number, bytes: Buffer) {
  const dir = uploadDir(uploadId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${index}.part`), bytes);
}

async function readDiskChunk(uploadId: string, index: number) {
  try {
    return await readFile(path.join(uploadDir(uploadId), `${index}.part`));
  } catch {
    return null;
  }
}

async function readChunk(uploadId: string, index: number) {
  if (hasDatabase()) return readDatabaseChunk(uploadId, index);
  return readDiskChunk(uploadId, index);
}

async function removeUpload(uploadId: string) {
  if (!hasDatabase()) {
    await rm(uploadDir(uploadId), { recursive: true, force: true }).catch(() => undefined);
    return;
  }
  const db = getPool();
  if (!db) return;
  await ensureUploadTables();
  await db.query(`delete from public.draft_image_uploads where id = $1`, [uploadId]).catch(() => undefined);
}

function uploadDir(uploadId: string) {
  const root = path.resolve(UPLOADS);
  const dir = path.resolve(root, uploadId);
  if (!dir.startsWith(`${root}${path.sep}`)) throw new ApiError(404, "not_found", "That photo upload is no longer available.");
  return dir;
}

async function writeDatabaseSession(session: UploadSession) {
  const db = getPool();
  if (!db) throw new ApiError(500, "internal", "The photo upload could not start. Try again.");
  await ensureUploadTables();
  await db.query(
    `insert into public.draft_image_uploads (id, draft_id, expected_bytes, chunk_size, chunk_count, created_at)
     values ($1, $2, $3, $4, $5, to_timestamp($6 / 1000.0))`,
    [session.id, session.draftId, session.expectedBytes, session.chunkSize, session.chunkCount, session.createdAt],
  );
}

async function readDatabaseSession(uploadId: string): Promise<UploadSession | null> {
  const db = getPool();
  if (!db) return null;
  await ensureUploadTables();
  const result = await db.query<{ id: string; draft_id: string; expected_bytes: number; chunk_size: number; chunk_count: number; created_at: Date }>(
    `select id, draft_id, expected_bytes, chunk_size, chunk_count, created_at from public.draft_image_uploads where id = $1`,
    [uploadId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    draftId: row.draft_id,
    expectedBytes: Number(row.expected_bytes),
    chunkSize: Number(row.chunk_size),
    chunkCount: Number(row.chunk_count),
    createdAt: new Date(row.created_at).getTime(),
  };
}

async function writeDatabaseChunk(uploadId: string, index: number, bytes: Buffer) {
  const db = getPool();
  if (!db) throw new ApiError(500, "internal", "The photo upload could not continue. Try again.");
  await ensureUploadTables();
  await db.query(
    `insert into public.draft_image_upload_chunks (upload_id, idx, bytes)
     values ($1, $2, $3)
     on conflict (upload_id, idx) do update set bytes = excluded.bytes`,
    [uploadId, index, bytes],
  );
}

async function readDatabaseChunk(uploadId: string, index: number) {
  const db = getPool();
  if (!db) return null;
  await ensureUploadTables();
  const result = await db.query<{ bytes: Buffer }>(
    `select bytes from public.draft_image_upload_chunks where upload_id = $1 and idx = $2`,
    [uploadId, index],
  );
  const bytes = result.rows[0]?.bytes;
  return bytes?.length ? Buffer.from(bytes) : null;
}

function ensureUploadTables(): Promise<void> {
  const db = getPool();
  if (!db) return Promise.resolve();
  if (!globalUploads.__posterniaDraftImageUploadTable) {
    globalUploads.__posterniaDraftImageUploadTable = (async () => {
      await db.query(
        `create table if not exists public.draft_image_uploads (
          id text primary key,
          draft_id text not null,
          expected_bytes integer not null,
          chunk_size integer not null,
          chunk_count integer not null,
          created_at timestamptz not null default now()
        )`,
      );
      await db.query(
        `create table if not exists public.draft_image_upload_chunks (
          upload_id text not null references public.draft_image_uploads(id) on delete cascade,
          idx integer not null,
          bytes bytea not null,
          primary key (upload_id, idx)
        )`,
      );
    })().catch((error: unknown) => {
      globalUploads.__posterniaDraftImageUploadTable = undefined;
      throw error;
    });
  }
  return globalUploads.__posterniaDraftImageUploadTable;
}
