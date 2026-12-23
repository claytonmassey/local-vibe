import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Store } from "./model";
import { seedStore } from "./seed";
import { directoryGroups } from "./directory-groups";
import { getPool, hasDatabase } from "./accounts";

const defaultFile = path.join(process.cwd(), "data", "runtime-store.json");
const serverlessFile = path.join("/tmp", "postlocal-runtime-store.json");
const SHARED_STORE_ID = "runtime";
const STORE_LOCK_KEY = 87423001;
const globalStore = globalThis as unknown as {
  __postlocalStores?: Map<string, Store>;
  __postlocalStoreDirty?: boolean;
  __postlocalStoreTable?: Promise<void>;
  __postlocalStoreQueue?: Promise<void>;
  __postlocalStoreClient?: PoolClient | null;
};

function storeFile(): string {
  const override = process.env.POSTLOCAL_STORE_PATH?.trim();
  if (override) return path.resolve(/*turbopackIgnore: true*/ override);
  // The deployment directory is read-only. /tmp is the writable location Vercel gives a function.
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) return serverlessFile;
  return defaultFile;
}

function cache(): Map<string, Store> {
  return globalStore.__postlocalStores ??= new Map<string, Store>();
}

function errorCode(error: unknown): string | undefined {
  return error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validateStore(value: unknown): asserts value is Store {
  if (!isRecord(value) || !Number.isSafeInteger(value.seedVersion)) {
    throw new Error("The saved Posternia data is invalid. It has not been replaced.");
  }
  const collections = [
    "users", "businesses", "sessions", "groups", "orders", "entitlements", "planItems", "drafts",
    "favorites", "corrections", "history", "stripeEventIds",
  ];
  for (const key of collections) {
    if (!Array.isArray(value[key])) throw new Error(`The saved Posternia ${key} collection is invalid. It has not been replaced.`);
  }
  if (!isRecord(value.edition) || !isRecord(value.offer)) {
    throw new Error("The saved Posternia edition or offer is invalid. It has not been replaced.");
  }
}

function load(file: string): Store {
  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (errorCode(error) !== "ENOENT") throw error;
    return persist(file, structuredClone(seedStore()));
  }
  const parsed: unknown = JSON.parse(raw);
  validateStore(parsed);
  // A fixture revision is not a data migration. Keep all existing customer and group records.
  return mergeDirectoryGroups(file, parsed);
}

function groupKey(url: string) {
  return url.toLowerCase().replace(/\/about\/?$/, "").replace(/\/$/, "");
}

/** Add master-directory groups that are not already stored. Existing records stay as they are. */
function mergeDirectoryGroups(file: string, store: Store): Store {
  const known = new Set(store.groups.map((group) => groupKey(group.url)));
  const missing = directoryGroups.filter((group) => !known.has(groupKey(group.url)) && !store.groups.some((item) => item.id === group.id));
  if (missing.length === 0) return store;
  store.groups.push(...structuredClone(missing));
  try {
    return persist(file, store);
  } catch {
    return store;
  }
}

function persist(file: string, store: Store): Store {
  validateStore(store);
  const contents = JSON.stringify(store);
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temporary, contents, { encoding: "utf8", flag: "wx", mode: 0o600 });
    fs.renameSync(temporary, file);
  } catch (error) {
    try {
      fs.rmSync(temporary, { force: true });
    } catch {
      // Keep the original persistence error; an unfinished temporary file is never loaded as data.
    }
    const code = errorCode(error);
    const readOnly = code === "EROFS" || code === "EACCES" || code === "EPERM";
    // A deployment that cannot create the file still has to render. The seed stays in memory
    // for this instance. An existing file is never replaced by a failed write.
    const missing = readOnly && !fs.existsSync(file);
    const vercelReadOnly = process.env.VERCEL === "1" && code === "EROFS";
    if (!missing && !vercelReadOnly) throw error;
  }
  cache().set(file, store);
  return store;
}

export function readStore(): Store {
  const file = storeFile();
  const existing = cache().get(file);
  if (existing) return mergeDirectoryGroups(file, existing);
  const store = load(file);
  cache().set(file, store);
  return store;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return !!value && (typeof value === "object" || typeof value === "function") && "then" in value && typeof value.then === "function";
}

/** Mutations are synchronous; failed callbacks and failed writes leave the prior cache and file intact. */
export function updateStore<T>(mutate: (store: Store) => T): T {
  const file = storeFile();
  const candidate = structuredClone(readStore());
  const result = mutate(candidate);
  if (isThenable(result)) {
    // Consume a rejected async callback without accepting any of its changes.
    void Promise.resolve(result).catch(() => undefined);
    throw new TypeError("Posternia store updates must use a synchronous callback.");
  }
  persist(file, candidate);
  markDirty();
  return result;
}

export function resetStore(): Store {
  if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test") {
    throw new Error("Posternia store reset is only available in development and tests.");
  }
  const store = persist(storeFile(), structuredClone(seedStore()));
  markDirty();
  return store;
}

function markDirty() {
  if (hasDatabase()) globalStore.__postlocalStoreDirty = true;
}

function sql(): Pool | PoolClient | null {
  return globalStore.__postlocalStoreClient ?? getPool();
}

function ensureRuntimeStoreTable(): Promise<void> {
  const db = getPool();
  if (!db) return Promise.resolve();
  if (!globalStore.__postlocalStoreTable) {
    globalStore.__postlocalStoreTable = db.query(
      `create table if not exists public.runtime_store (
        id text primary key,
        payload jsonb not null,
        updated_at timestamptz not null default now()
      )`,
    ).then(() => undefined).catch((error: unknown) => {
      globalStore.__postlocalStoreTable = undefined;
      throw error;
    });
  }
  return globalStore.__postlocalStoreTable;
}

async function readSharedPayload(): Promise<Store | null> {
  const db = sql();
  if (!db) return null;
  const result = await db.query<{ payload: unknown }>(
    `select payload from public.runtime_store where id = $1`,
    [SHARED_STORE_ID],
  );
  const payload = result.rows[0]?.payload;
  if (payload == null) return null;
  validateStore(payload);
  return structuredClone(payload);
}

async function writeSharedPayload(store: Store): Promise<void> {
  const db = sql();
  if (!db) return;
  validateStore(store);
  await db.query(
    `insert into public.runtime_store (id, payload, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (id) do update set payload = excluded.payload, updated_at = now()`,
    [SHARED_STORE_ID, JSON.stringify(store)],
  );
}

async function withStoreLock<T>(run: () => Promise<T>): Promise<T> {
  const previous = globalStore.__postlocalStoreQueue ?? Promise.resolve();
  let release!: () => void;
  globalStore.__postlocalStoreQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous.catch(() => undefined);
  const db = getPool();
  if (!db) {
    try {
      return await run();
    } finally {
      release();
    }
  }
  const client = await db.connect();
  globalStore.__postlocalStoreClient = client;
  try {
    await client.query("BEGIN");
    await ensureRuntimeStoreTable();
    await client.query("select pg_advisory_xact_lock($1)", [STORE_LOCK_KEY]);
    const result = await run();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Keep the original store error.
    }
    throw error;
  } finally {
    globalStore.__postlocalStoreClient = null;
    client.release();
    release();
  }
}

async function hydrateLocked(): Promise<void> {
  const file = storeFile();
  let store = await readSharedPayload();
  if (!store) {
    store = load(file);
    const db = sql();
    if (db) {
      await db.query(
        `insert into public.runtime_store (id, payload) values ($1, $2::jsonb) on conflict (id) do nothing`,
        [SHARED_STORE_ID, JSON.stringify(store)],
      );
      store = (await readSharedPayload()) ?? store;
    }
  }
  const before = store.groups.length;
  store = mergeDirectoryGroups(file, store);
  cache().set(file, store);
  if (process.env.VERCEL !== "1") {
    try {
      persist(file, store);
    } catch {
      // The shared database remains the source of truth if the local file cannot be written.
    }
  }
  globalStore.__postlocalStoreDirty = store.groups.length !== before;
  if (globalStore.__postlocalStoreDirty) await flushLocked();
}

async function flushLocked(): Promise<void> {
  if (!hasDatabase() || !globalStore.__postlocalStoreDirty) return;
  const store = cache().get(storeFile()) ?? readStore();
  await writeSharedPayload(store);
  globalStore.__postlocalStoreDirty = false;
}

/** Load the shared planner store so local and deployed apps read the same groups and follows. */
export async function hydrateStore(): Promise<void> {
  if (!hasDatabase()) return;
  await withStoreLock(() => hydrateLocked());
}

export async function flushStore(): Promise<void> {
  if (!hasDatabase()) return;
  await withStoreLock(() => flushLocked());
}

export async function withSharedStore<T>(run: () => Promise<T> | T): Promise<T> {
  if (!hasDatabase()) return await run();
  return withStoreLock(async () => {
    await hydrateLocked();
    try {
      const result = await run();
      await flushLocked();
      return result;
    } catch (error) {
      await flushLocked();
      throw error;
    }
  });
}
