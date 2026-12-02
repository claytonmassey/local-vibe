import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Store } from "./model";
import { seedStore } from "./seed";

const defaultFile = path.join(process.cwd(), "data", "runtime-store.json");
const globalStore = globalThis as unknown as { __postlocalStores?: Map<string, Store> };

function storeFile(): string | null {
  const override = process.env.POSTLOCAL_STORE_PATH?.trim();
  if (override) return path.resolve(/*turbopackIgnore: true*/ override);
  // The deployed preview has no durable filesystem. Select its memory backend
  // before doing I/O, without depending on optional Vercel system variables.
  return process.env.NODE_ENV === "production" ? null : defaultFile;
}

function storeKey(file: string | null): string {
  return file ?? "memory:postlocal-production-preview";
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
    throw new Error("The saved Post Local data is invalid. It has not been replaced.");
  }
  const collections = [
    "users", "businesses", "sessions", "groups", "orders", "entitlements", "planItems", "drafts",
    "favorites", "corrections", "history", "stripeEventIds",
  ];
  for (const key of collections) {
    if (!Array.isArray(value[key])) throw new Error(`The saved Post Local ${key} collection is invalid. It has not been replaced.`);
  }
  if (!isRecord(value.edition) || !isRecord(value.offer)) {
    throw new Error("The saved Post Local edition or offer is invalid. It has not been replaced.");
  }
}

function load(file: string | null): Store {
  if (file === null) return persist(null, structuredClone(seedStore()));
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
  return parsed;
}

function persist(file: string | null, store: Store): Store {
  validateStore(store);
  const contents = JSON.stringify(store);
  if (file === null) {
    cache().set(storeKey(file), store);
    return store;
  }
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
    throw error;
  }
  cache().set(storeKey(file), store);
  return store;
}

export function readStore(): Store {
  const file = storeFile();
  const existing = cache().get(storeKey(file));
  if (existing) return existing;
  const store = load(file);
  cache().set(storeKey(file), store);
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
    throw new TypeError("Post Local store updates must use a synchronous callback.");
  }
  persist(file, candidate);
  return result;
}

export function resetStore(): Store {
  if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test") {
    throw new Error("Post Local store reset is only available in development and tests.");
  }
  return persist(storeFile(), structuredClone(seedStore()));
}
