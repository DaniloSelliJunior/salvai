import { randomUUID } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FileNotFoundError,
  HardLinksNotSupportedError,
} from "../../src/storage/file-storage";
import {
  LocalFileStorage,
  STALE_TEMP_AGE_MS,
} from "../../src/storage/local-file-storage";

let root: string;
let dir: string;
let storage: LocalFileStorage;

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "salvai-storage-"));
  // A folder that does not exist yet: open() must create it.
  dir = path.join(root, "files");
  storage = await LocalFileStorage.open(dir);
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

const bytes = (text: string) => new TextEncoder().encode(text);
const readText = async (id: string) =>
  new Response(await storage.read(id)).text();

// FileHandle is not exported by Node; take its prototype from a real handle.
async function fileHandlePrototype() {
  const handle = await fsp.open(path.join(root, "probe"), "w");
  await handle.close();
  fs.rmSync(path.join(root, "probe"));
  return Object.getPrototypeOf(handle);
}

describe("save and read", () => {
  it("saves and streams back the same bytes", async () => {
    const id = randomUUID();
    await storage.save(id, bytes("%PDF-1.7 conteúdo"));
    expect(await readText(id)).toBe("%PDF-1.7 conteúdo");
  });

  it("returns a web stream, not the whole file", async () => {
    const id = randomUUID();
    await storage.save(id, new Uint8Array(3 * 1024 * 1024).fill(7));
    const stream = await storage.read(id);
    expect(stream).toBeInstanceOf(ReadableStream);
    const reader = stream.getReader();
    const first = await reader.read();
    // Comes in chunks smaller than the file.
    expect(first.value!.byteLength).toBeLessThan(3 * 1024 * 1024);
    await reader.cancel();
  });

  it("names the file after the ID and leaves no temporary file", async () => {
    const id = randomUUID();
    await storage.save(id, bytes("x"));
    expect(fs.readdirSync(dir)).toEqual([id]);
  });

  it("syncs the file to disk before giving it its real name", async () => {
    const proto = await fileHandlePrototype();
    const order: string[] = [];
    vi.spyOn(proto, "sync").mockImplementation(async function () {
      order.push("sync");
    });
    vi.spyOn(fsp, "link").mockImplementation(async (from, to) => {
      order.push("link");
      fs.linkSync(from, to);
    });
    await storage.save(randomUUID(), bytes("x"));
    // File sync, link, then the folder sync.
    expect(order).toEqual(["sync", "link", "sync"]);
  });
});

describe("required safety cases", () => {
  it("rejects paths such as ../../.env, so nothing escapes the folder", async () => {
    for (const id of ["../../.env", "../escape", "a/b", "", "plano.pdf"]) {
      await expect(storage.save(id, bytes("x"))).rejects.toThrow(/inválido/);
      await expect(storage.read(id)).rejects.toThrow(/inválido/);
      await expect(storage.delete(id)).rejects.toThrow(/inválido/);
    }
    expect(fs.readdirSync(root)).toEqual(["files"]);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it("fails on a repeated save with the same ID and keeps the original", async () => {
    const id = randomUUID();
    await storage.save(id, bytes("original"));
    await expect(storage.save(id, bytes("outro"))).rejects.toThrow(/EEXIST/);
    expect(await readText(id)).toBe("original");
    expect(fs.readdirSync(dir)).toEqual([id]);
  });

  it("deletes a file", async () => {
    const id = randomUUID();
    await storage.save(id, bytes("x"));
    await storage.delete(id);
    await expect(storage.read(id)).rejects.toBeInstanceOf(FileNotFoundError);
  });

  it("does not fail when deleting a file that does not exist", async () => {
    await expect(storage.delete(randomUUID())).resolves.toBeUndefined();
  });

  it("leaves no file behind when the write fails midway", async () => {
    const proto = await fileHandlePrototype();
    // The bytes were written to the temporary file; then the disk fails.
    vi.spyOn(proto, "sync").mockRejectedValue(
      Object.assign(new Error("EIO: i/o error"), { code: "EIO" }),
    );
    const id = randomUUID();
    await expect(storage.save(id, bytes("metade"))).rejects.toThrow(/EIO/);
    expect(fs.readdirSync(dir)).toEqual([]);
    await expect(storage.read(id)).rejects.toBeInstanceOf(FileNotFoundError);
  });

  it("leaves no file behind when the final link fails", async () => {
    vi.spyOn(fsp, "link").mockRejectedValue(
      Object.assign(new Error("ENOSPC: no space left"), { code: "ENOSPC" }),
    );
    await expect(storage.save(randomUUID(), bytes("x"))).rejects.toThrow(
      /ENOSPC/,
    );
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});

describe("filesystems without hard links", () => {
  it.each(["EPERM", "ENOTSUP", "EOPNOTSUPP"])(
    "explains the problem clearly on %s",
    async (code) => {
      vi.spyOn(fsp, "link").mockRejectedValue(
        Object.assign(new Error(code), { code }),
      );
      const error = await storage
        .save(randomUUID(), bytes("x"))
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(HardLinksNotSupportedError);
      expect((error as Error).message).toMatch(/não suporta hard links/);
      expect((error as Error).message).toContain(dir);
      expect(fs.readdirSync(dir)).toEqual([]);
    },
  );
});

describe("stale temporary files", () => {
  function makeTemp(name: string, ageMs: number) {
    const file = path.join(dir, name);
    fs.writeFileSync(file, "x");
    const when = new Date(Date.now() - ageMs);
    fs.utimesSync(file, when, when);
  }

  it("removes temporary files older than 1 hour when the storage opens", async () => {
    const kept = randomUUID();
    await storage.save(kept, bytes("real"));
    makeTemp(`.${randomUUID()}.${randomUUID()}.tmp`, STALE_TEMP_AGE_MS + 60_000);
    const recent = `.${randomUUID()}.${randomUUID()}.tmp`;
    makeTemp(recent, 60_000);

    await LocalFileStorage.open(dir);

    expect(fs.readdirSync(dir).sort()).toEqual([kept, recent].sort());
  });

  it("never removes real files, however old", async () => {
    const id = randomUUID();
    await storage.save(id, bytes("antigo"));
    const old = new Date(Date.now() - 10 * STALE_TEMP_AGE_MS);
    fs.utimesSync(path.join(dir, id), old, old);

    await LocalFileStorage.open(dir);

    expect(await readText(id)).toBe("antigo");
  });
});
