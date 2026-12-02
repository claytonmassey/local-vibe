import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEED_VERSION, type Store } from "./model";
import { seedStore } from "./seed";
import { readStore, resetStore, updateStore } from "./store";

let directory: string;
let file: string;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "postlocal-store-"));
  file = path.join(directory, "runtime-store.json");
  vi.stubEnv("POSTLOCAL_STORE_PATH", file);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(directory, { recursive: true, force: true });
});

function savedStore(): Store {
  return JSON.parse(fs.readFileSync(file, "utf8")) as Store;
}

function fsError(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`Test filesystem error: ${code}`), { code });
}

describe("local store persistence", () => {
  it("creates a missing store at the explicit path and keeps different paths isolated", () => {
    expect(readStore().seedVersion).toBe(SEED_VERSION);
    updateStore((store) => { store.businesses[0].name = "First store business"; });
    const second = path.join(directory, "other-store.json");
    vi.stubEnv("POSTLOCAL_STORE_PATH", second);
    expect(readStore().businesses[0].name).not.toBe("First store business");
    updateStore((store) => { store.businesses[0].name = "Second store business"; });
    vi.stubEnv("POSTLOCAL_STORE_PATH", file);
    expect(readStore().businesses[0].name).toBe("First store business");
    expect(savedStore().businesses[0].name).toBe("First store business");
    expect(JSON.parse(fs.readFileSync(second, "utf8")).businesses[0].name).toBe("Second store business");
  });

  it("preserves customer data and publisher changes across a fixture version change", () => {
    const existing = structuredClone(seedStore(new Date("2026-11-22T12:00:00Z")));
    existing.seedVersion = SEED_VERSION - 1;
    existing.users.push({ id: "kept_user", name: "Existing customer", email: "kept@example.test", role: "buyer", passwordHash: null });
    existing.groups[0].name = "Publisher-edited group name";
    existing.groups.push({ ...structuredClone(existing.groups[0]), id: "kept_group", name: "Customer-submitted group", fixture: false });
    existing.edition.version = "customer-edition-version";
    const source = JSON.stringify({ ...existing, futureMetadata: { keep: true } });
    fs.writeFileSync(file, source);
    expect(readStore()).toEqual(JSON.parse(source));
    expect(readStore().seedVersion).toBe(SEED_VERSION - 1);
    expect(fs.readFileSync(file, "utf8")).toBe(source);
  });

  it("leaves both cached and saved data unchanged when a callback fails after mutation", () => {
    const before = structuredClone(readStore());
    expect(() => updateStore((store) => {
      store.groups[0].name = "Partial mutation";
      store.businesses.splice(0, 1);
      throw new Error("Validation failed");
    })).toThrow("Validation failed");
    expect(readStore()).toEqual(before);
    expect(savedStore()).toEqual(before);
  });

  it("rejects asynchronous mutations without accepting their early or late changes", async () => {
    const before = structuredClone(readStore());
    expect(() => updateStore(async (store) => {
      store.groups[0].name = "Early async mutation";
      await Promise.resolve();
      store.groups[0].name = "Late async mutation";
    })).toThrow("synchronous callback");
    await Promise.resolve();
    expect(readStore()).toEqual(before);
    expect(savedStore()).toEqual(before);
  });

  it("writes a temporary file in the same directory and atomically replaces the saved file", () => {
    readStore();
    const write = vi.spyOn(fs, "writeFileSync");
    const rename = vi.spyOn(fs, "renameSync");
    expect(updateStore((store) => {
      store.businesses[0].name = "Saved change";
      return "saved";
    })).toBe("saved");
    const temporary = String(write.mock.calls[0][0]);
    expect(temporary).not.toBe(file);
    expect(path.dirname(temporary)).toBe(directory);
    expect(rename).toHaveBeenCalledWith(temporary, file);
    expect(fs.readdirSync(directory)).toEqual(["runtime-store.json"]);
    expect(readStore().businesses[0].name).toBe("Saved change");
    expect(savedStore().businesses[0].name).toBe("Saved change");
  });

  it("keeps the previous file and cache when the atomic rename fails", () => {
    const before = structuredClone(readStore());
    const error = fsError("ENOSPC");
    vi.spyOn(fs, "renameSync").mockImplementation(() => { throw error; });
    expect(() => updateStore((store) => { store.groups[0].name = "Unsaved change"; })).toThrow(error);
    expect(readStore()).toEqual(before);
    expect(savedStore()).toEqual(before);
    expect(fs.readdirSync(directory)).toEqual(["runtime-store.json"]);
  });

  it.each(["{ broken JSON", "null", "{}", '{"seedVersion":5,"users":[]}'])("never replaces corrupt or incomplete saved data: %s", (source) => {
    fs.writeFileSync(file, source);
    expect(() => readStore()).toThrow();
    expect(() => readStore()).toThrow();
    expect(fs.readFileSync(file, "utf8")).toBe(source);
  });

  it("does not seed over an unreadable existing file", () => {
    const source = JSON.stringify(seedStore(new Date("2026-11-22T12:00:00Z")));
    fs.writeFileSync(file, source);
    const read = vi.spyOn(fs, "readFileSync").mockImplementation(() => { throw fsError("EACCES"); });
    const write = vi.spyOn(fs, "writeFileSync");
    expect(() => readStore()).toThrow("EACCES");
    expect(write).not.toHaveBeenCalled();
    read.mockRestore();
    expect(fs.readFileSync(file, "utf8")).toBe(source);
  });

  it("starts a production preview without filesystem access or optional Vercel variables", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("POSTLOCAL_STORE_PATH", undefined);
    const read = vi.spyOn(fs, "readFileSync").mockImplementation(() => { throw fsError("EACCES"); });
    const mkdir = vi.spyOn(fs, "mkdirSync").mockImplementation(() => { throw fsError("EACCES"); });
    const write = vi.spyOn(fs, "writeFileSync").mockImplementation(() => { throw fsError("EROFS"); });
    const rename = vi.spyOn(fs, "renameSync").mockImplementation(() => { throw fsError("EPERM"); });
    expect(readStore().seedVersion).toBe(SEED_VERSION);
    updateStore((store) => { store.businesses[0].name = "Warm preview change"; });
    expect(readStore().businesses[0].name).toBe("Warm preview change");
    expect(() => updateStore((store) => {
      store.businesses[0].name = "Failed preview change";
      throw new Error("Validation failed");
    })).toThrow("Validation failed");
    expect(readStore().businesses[0].name).toBe("Warm preview change");
    vi.stubEnv("VERCEL", "1");
    expect(readStore().businesses[0].name).toBe("Warm preview change");
    expect(read).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(rename).not.toHaveBeenCalled();
  });

  it.each(["EROFS", "EACCES", "ENOSPC", "EIO"])("does not hide %s for an explicit production file store", (code) => {
    const before = structuredClone(readStore());
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.spyOn(fs, "writeFileSync").mockImplementation(() => { throw fsError(code); });
    expect(() => updateStore((store) => { store.groups[0].name = "Unsaved change"; })).toThrow(code);
    expect(readStore()).toEqual(before);
    expect(savedStore()).toEqual(before);
  });

  it("does not silently fall back to memory for a read-only local filesystem", () => {
    const before = structuredClone(readStore());
    vi.spyOn(fs, "writeFileSync").mockImplementation(() => { throw fsError("EROFS"); });
    expect(() => updateStore((store) => { store.groups[0].name = "Unsaved change"; })).toThrow("EROFS");
    expect(readStore()).toEqual(before);
    expect(savedStore()).toEqual(before);
  });

  it("resets only when explicitly called in a development or test environment", () => {
    updateStore((store) => { store.businesses[0].name = "Changed business"; });
    vi.stubEnv("NODE_ENV", "production");
    expect(() => resetStore()).toThrow("development and tests");
    expect(readStore().businesses[0].name).toBe("Changed business");
    vi.stubEnv("NODE_ENV", undefined);
    expect(() => resetStore()).toThrow("development and tests");
    vi.stubEnv("NODE_ENV", "test");
    expect(resetStore().businesses[0].name).not.toBe("Changed business");
    expect(savedStore()).toEqual(readStore());
  });
});
