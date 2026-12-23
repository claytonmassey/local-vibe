import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getPool, hasDatabase } from "./accounts";

const COVERS = path.join(process.cwd(), "data", "group-covers");
const MAX_IMAGE_BYTES = 1_500_000;
const EXTENSIONS = ["jpg", "png", "webp", "gif", "avif"] as const;
const CRAWLER = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

type CoverExt = (typeof EXTENSIONS)[number];

const globalCovers = globalThis as unknown as { __posterniaCoverTable?: Promise<void> };

export function coverPath(id: string, ext: string | null | undefined): string | null {
  if (!/^[\w-]+$/.test(id) || !ext || !/^(jpg|png|webp|gif|avif)$/.test(ext)) return null;
  const root = path.resolve(COVERS);
  const file = path.resolve(root, `${id}.${ext}`);
  if (!file.startsWith(`${root}${path.sep}`)) return null;
  return file;
}

export function safeImageUrl(raw: string | null): string | null {
  if (!raw) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();
  const allowed = host === "facebook.com" || host === "fb.com" || host.endsWith(".facebook.com") || host.endsWith(".fbcdn.net") || host === "fbcdn.net" || host.endsWith(".fbsbx.com") || host === "fbsbx.com";
  if (!allowed) return null;
  if (host.endsWith(".fbcdn.net") && (host.startsWith("static.") || parsed.pathname.includes("/rsrc.php/"))) return null;
  return parsed.toString();
}

export async function saveGroupCover(id: string, imageUrl: string): Promise<string | null> {
  if (!/^[\w-]+$/.test(id)) return null;
  if (imageUrl.startsWith("data:image/")) return saveDataCover(id, imageUrl);
  const safe = safeImageUrl(imageUrl);
  if (!safe) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(safe, {
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
      headers: {
        "user-agent": CRAWLER,
        accept: "image/avif,image/webp,image/apng,image/*,*/*",
        referer: "https://www.facebook.com/",
      },
    });
    if (!response.ok || !response.body) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = response.body.getReader();
    while (true) {
      const step = await reader.read();
      if (step.done) break;
      total += step.value.byteLength;
      if (total > MAX_IMAGE_BYTES) return null;
      chunks.push(step.value);
    }
    return writeCover(id, Buffer.concat(chunks));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function readGroupCover(id: string, ext?: string | null): Promise<{ ext: CoverExt; bytes: Buffer } | null> {
  if (!/^[\w-]+$/.test(id)) return null;
  const stored = await readDatabaseCover(id);
  if (stored) return stored;
  const disk = await readDiskCover(id, ext);
  if (!disk) return null;
  await writeDatabaseCover(id, disk.ext, disk.bytes).catch(() => undefined);
  return disk;
}

export async function removeGroupCover(id: string, ext: string | null | undefined) {
  const file = coverPath(id, ext);
  if (file) await unlink(file).catch(() => undefined);
  const db = getPool();
  if (!db || !/^[\w-]+$/.test(id)) return;
  await ensureCoverTable();
  await db.query(`delete from public.group_covers where group_id = $1`, [id]).catch(() => undefined);
}

async function saveDataCover(id: string, dataUrl: string): Promise<string | null> {
  const match = /^data:image\/(?:jpeg|jpg|png|webp|gif|avif);base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  if (bytes.length < 32 || bytes.length > MAX_IMAGE_BYTES) return null;
  return writeCover(id, bytes);
}

async function writeCover(id: string, bytes: Buffer): Promise<string | null> {
  const ext = sniffImage(bytes);
  if (!ext) return null;
  let saved = false;
  if (hasDatabase()) {
    await writeDatabaseCover(id, ext, bytes);
    saved = true;
  }
  const file = coverPath(id, ext);
  if (file) {
    try {
      await mkdir(COVERS, { recursive: true });
      await writeFile(file, bytes);
      saved = true;
    } catch (error) {
      if (!saved) throw error;
    }
  }
  return saved ? ext : null;
}

async function readDatabaseCover(id: string): Promise<{ ext: CoverExt; bytes: Buffer } | null> {
  const db = getPool();
  if (!db) return null;
  await ensureCoverTable();
  const result = await db.query<{ ext: string; bytes: Buffer }>(
    `select ext, bytes from public.group_covers where group_id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row || !isCoverExt(row.ext) || !row.bytes?.length) return null;
  return { ext: row.ext, bytes: Buffer.from(row.bytes) };
}

async function writeDatabaseCover(id: string, ext: CoverExt, bytes: Buffer) {
  const db = getPool();
  if (!db) return;
  await ensureCoverTable();
  await db.query(
    `insert into public.group_covers (group_id, ext, bytes, updated_at)
     values ($1, $2, $3, now())
     on conflict (group_id) do update set ext = excluded.ext, bytes = excluded.bytes, updated_at = now()`,
    [id, ext, bytes],
  );
}

async function readDiskCover(id: string, ext?: string | null): Promise<{ ext: CoverExt; bytes: Buffer } | null> {
  const candidates = ext && isCoverExt(ext) ? [ext, ...EXTENSIONS.filter((item) => item !== ext)] : [...EXTENSIONS];
  for (const candidate of candidates) {
    const file = coverPath(id, candidate);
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

function ensureCoverTable(): Promise<void> {
  const db = getPool();
  if (!db) return Promise.resolve();
  if (!globalCovers.__posterniaCoverTable) {
    globalCovers.__posterniaCoverTable = db.query(
      `create table if not exists public.group_covers (
        group_id text primary key,
        ext text not null,
        bytes bytea not null,
        updated_at timestamptz not null default now()
      )`,
    ).then(() => undefined).catch((error: unknown) => {
      globalCovers.__posterniaCoverTable = undefined;
      throw error;
    });
  }
  return globalCovers.__posterniaCoverTable;
}

function isCoverExt(value: string): value is CoverExt {
  return (EXTENSIONS as readonly string[]).includes(value);
}

function sniffImage(bytes: Buffer): CoverExt | null {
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
