import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getPool, hasDatabase } from "./accounts";

export const MAX_BUSINESS_LOGO_BYTES = 2 * 1024 * 1024;

function logoDir() {
  const store = process.env.POSTLOCAL_STORE_PATH;
  if (store) return path.join(path.dirname(store), "business-logos");
  return path.join(process.cwd(), "data", "business-logos");
}
const EXTENSIONS = ["jpg", "png", "webp", "gif", "avif"] as const;

type LogoExt = (typeof EXTENSIONS)[number];

const globalLogos = globalThis as unknown as { __posterniaBusinessLogoTable?: Promise<void> };

export function businessLogoPath(id: string, ext: string | null | undefined): string | null {
  if (!/^[\w-]+$/.test(id) || !ext || !/^(jpg|png|webp|gif|avif)$/.test(ext)) return null;
  const root = path.resolve(logoDir());
  const file = path.resolve(root, `${id}.${ext}`);
  if (!file.startsWith(`${root}${path.sep}`)) return null;
  return file;
}

export function businessLogoFromDataUrl(dataUrl: string): Buffer | null {
  const match = /^data:image\/(?:jpeg|jpg|png|webp|gif|avif);base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  if (bytes.length < 32 || bytes.length > MAX_BUSINESS_LOGO_BYTES) return null;
  return bytes;
}

export async function saveBusinessLogoFile(id: string, bytes: Buffer): Promise<string | null> {
  if (!/^[\w-]+$/.test(id) || bytes.length < 32 || bytes.length > MAX_BUSINESS_LOGO_BYTES) return null;
  const ext = sniffImage(bytes);
  if (!ext) return null;
  let saved = false;
  if (hasDatabase()) {
    await writeDatabaseLogo(id, ext, bytes);
    saved = true;
  }
  const file = businessLogoPath(id, ext);
  if (file) {
    try {
      await mkdir(logoDir(), { recursive: true });
      await writeFile(file, bytes);
      saved = true;
    } catch (error) {
      if (!saved) throw error;
    }
  }
  return saved ? ext : null;
}

export async function readBusinessLogo(id: string, ext?: string | null): Promise<{ ext: LogoExt; bytes: Buffer } | null> {
  if (!/^[\w-]+$/.test(id)) return null;
  const stored = await readDatabaseLogo(id);
  if (stored) return stored;
  return readDiskLogo(id, ext);
}

export async function removeBusinessLogoFile(id: string, ext: string | null | undefined) {
  const file = businessLogoPath(id, ext);
  if (file) await unlink(file).catch(() => undefined);
  const db = getPool();
  if (!db || !/^[\w-]+$/.test(id)) return;
  await ensureLogoTable();
  await db.query(`delete from public.business_logos where business_id = $1`, [id]).catch(() => undefined);
}

async function readDatabaseLogo(id: string): Promise<{ ext: LogoExt; bytes: Buffer } | null> {
  const db = getPool();
  if (!db) return null;
  await ensureLogoTable();
  const result = await db.query<{ ext: string; bytes: Buffer }>(
    `select ext, bytes from public.business_logos where business_id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row || !isLogoExt(row.ext) || !row.bytes?.length) return null;
  return { ext: row.ext, bytes: Buffer.from(row.bytes) };
}

async function writeDatabaseLogo(id: string, ext: LogoExt, bytes: Buffer) {
  const db = getPool();
  if (!db) return;
  await ensureLogoTable();
  await db.query(
    `insert into public.business_logos (business_id, ext, bytes, updated_at)
     values ($1, $2, $3, now())
     on conflict (business_id) do update set ext = excluded.ext, bytes = excluded.bytes, updated_at = now()`,
    [id, ext, bytes],
  );
}

async function readDiskLogo(id: string, ext?: string | null): Promise<{ ext: LogoExt; bytes: Buffer } | null> {
  const candidates = ext && isLogoExt(ext) ? [ext, ...EXTENSIONS.filter((item) => item !== ext)] : [...EXTENSIONS];
  for (const candidate of candidates) {
    const file = businessLogoPath(id, candidate);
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

function ensureLogoTable(): Promise<void> {
  const db = getPool();
  if (!db) return Promise.resolve();
  if (!globalLogos.__posterniaBusinessLogoTable) {
    globalLogos.__posterniaBusinessLogoTable = db.query(
      `create table if not exists public.business_logos (
        business_id text primary key,
        ext text not null,
        bytes bytea not null,
        updated_at timestamptz not null default now()
      )`,
    ).then(() => undefined).catch((error: unknown) => {
      globalLogos.__posterniaBusinessLogoTable = undefined;
      throw error;
    });
  }
  return globalLogos.__posterniaBusinessLogoTable;
}

function isLogoExt(value: string): value is LogoExt {
  return (EXTENSIONS as readonly string[]).includes(value);
}

function sniffImage(bytes: Buffer): LogoExt | null {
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
