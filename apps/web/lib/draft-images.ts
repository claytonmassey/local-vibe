import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getPool, hasDatabase } from "./accounts";

const IMAGES = path.join(process.cwd(), "data", "draft-images");
export const MAX_DRAFT_IMAGE_BYTES = 24 * 1024 * 1024;
const EXTENSIONS = ["jpg", "png", "webp", "gif", "avif"] as const;

type ImageExt = (typeof EXTENSIONS)[number];

const globalImages = globalThis as unknown as { __posterniaDraftImageTable?: Promise<void> };

export function draftImagePath(id: string, ext: string | null | undefined): string | null {
  if (!/^[\w-]+$/.test(id) || !ext || !/^(jpg|png|webp|gif|avif)$/.test(ext)) return null;
  const root = path.resolve(IMAGES);
  const file = path.resolve(root, `${id}.${ext}`);
  if (!file.startsWith(`${root}${path.sep}`)) return null;
  return file;
}

export function draftImageFromDataUrl(dataUrl: string): Buffer | null {
  const match = /^data:image\/(?:jpeg|jpg|png|webp|gif|avif);base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  if (bytes.length < 32 || bytes.length > MAX_DRAFT_IMAGE_BYTES) return null;
  return bytes;
}

export async function saveDraftImageFile(id: string, bytes: Buffer): Promise<string | null> {
  if (!/^[\w-]+$/.test(id) || bytes.length < 32 || bytes.length > MAX_DRAFT_IMAGE_BYTES) return null;
  const ext = sniffImage(bytes);
  if (!ext) return null;
  let saved = false;
  if (hasDatabase()) {
    await writeDatabaseImage(id, ext, bytes);
    saved = true;
  }
  const file = draftImagePath(id, ext);
  if (file) {
    try {
      await mkdir(IMAGES, { recursive: true });
      await writeFile(file, bytes);
      saved = true;
    } catch (error) {
      if (!saved) throw error;
    }
  }
  return saved ? ext : null;
}

export async function readDraftImage(id: string, ext?: string | null): Promise<{ ext: ImageExt; bytes: Buffer } | null> {
  if (!/^[\w-]+$/.test(id)) return null;
  const stored = await readDatabaseImage(id);
  if (stored) return stored;
  return readDiskImage(id, ext);
}

export async function removeDraftImageFile(id: string, ext: string | null | undefined) {
  const file = draftImagePath(id, ext);
  if (file) await unlink(file).catch(() => undefined);
  const db = getPool();
  if (!db || !/^[\w-]+$/.test(id)) return;
  await ensureImageTable();
  await db.query(`delete from public.draft_images where draft_id = $1`, [id]).catch(() => undefined);
}

async function readDatabaseImage(id: string): Promise<{ ext: ImageExt; bytes: Buffer } | null> {
  const db = getPool();
  if (!db) return null;
  await ensureImageTable();
  const result = await db.query<{ ext: string; bytes: Buffer }>(
    `select ext, bytes from public.draft_images where draft_id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row || !isImageExt(row.ext) || !row.bytes?.length) return null;
  return { ext: row.ext, bytes: Buffer.from(row.bytes) };
}

async function writeDatabaseImage(id: string, ext: ImageExt, bytes: Buffer) {
  const db = getPool();
  if (!db) return;
  await ensureImageTable();
  await db.query(
    `insert into public.draft_images (draft_id, ext, bytes, updated_at)
     values ($1, $2, $3, now())
     on conflict (draft_id) do update set ext = excluded.ext, bytes = excluded.bytes, updated_at = now()`,
    [id, ext, bytes],
  );
}

async function readDiskImage(id: string, ext?: string | null): Promise<{ ext: ImageExt; bytes: Buffer } | null> {
  const candidates = ext && isImageExt(ext) ? [ext, ...EXTENSIONS.filter((item) => item !== ext)] : [...EXTENSIONS];
  for (const candidate of candidates) {
    const file = draftImagePath(id, candidate);
    if (!file) continue;
    try {
      const bytes = await readFile(file);
      if (bytes.length) return { ext: candidate, bytes };
    } catch {
      // Try the next saved extension.
    }
  }
  return null;
}

function ensureImageTable(): Promise<void> {
  const db = getPool();
  if (!db) return Promise.resolve();
  if (!globalImages.__posterniaDraftImageTable) {
    globalImages.__posterniaDraftImageTable = db.query(
      `create table if not exists public.draft_images (
        draft_id text primary key,
        ext text not null,
        bytes bytea not null,
        updated_at timestamptz not null default now()
      )`,
    ).then(() => undefined).catch((error: unknown) => {
      globalImages.__posterniaDraftImageTable = undefined;
      throw error;
    });
  }
  return globalImages.__posterniaDraftImageTable;
}

function isImageExt(value: string): value is ImageExt {
  return (EXTENSIONS as readonly string[]).includes(value);
}

function sniffImage(bytes: Buffer): ImageExt | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length > 6 && bytes.toString("ascii", 0, 4) === "GIF8") return "gif";
  if (bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (bytes.length > 12 && bytes.toString("ascii", 4, 8) === "ftyp") {
    const brand = bytes.toString("ascii", 8, 12);
    if (brand === "avif" || brand === "avis") return "avif";
  }
  return null;
}
