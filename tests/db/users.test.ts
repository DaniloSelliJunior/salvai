import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDatabase } from "../../src/db/open";
import { users } from "../../src/db/schema";
import { ensureSingleUser } from "../../src/db/users";
import { createTestDb } from "../helpers/test-db";

// Outside a request, Next's connection() has nothing to wait for.
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "127.0.0.1:3000" }) }));

let ctx: ReturnType<typeof createTestDb>;

beforeEach(() => {
  ctx = createTestDb();
});

afterEach(() => {
  delete (globalThis as { salvaiDb?: unknown }).salvaiDb;
  vi.unstubAllEnvs();
  ctx.cleanup();
});

describe("ensureSingleUser", () => {
  it("is synchronous: returns the user itself, not a promise", () => {
    const user = ensureSingleUser(ctx.db);
    expect(user).not.toBeInstanceOf(Promise);
    expect(user.name).toBe("Estudante");
    expect(user.email).toBeNull();
  });

  it("creates the user once and then returns the same one", () => {
    const first = ensureSingleUser(ctx.db);
    const second = ensureSingleUser(ctx.db);
    expect(second.id).toBe(first.id);
    expect(ctx.db.select().from(users).all()).toHaveLength(1);
  });

  it("is seen by another connection to the same file", () => {
    const first = ensureSingleUser(ctx.db);
    const other = openDatabase(ctx.file);
    try {
      expect(ensureSingleUser(other).id).toBe(first.id);
      expect(other.select().from(users).all()).toHaveLength(1);
    } finally {
      other.$client.close();
    }
  });

  // The guarantee that keeps an `await` out of the transaction: if someone
  // makes the callback async, better-sqlite3 refuses to run it.
  it("cannot be turned into an async transaction by mistake", () => {
    expect(() =>
      ctx.db.transaction(async (tx) => tx.select().from(users).all()),
    ).toThrow(/cannot return a promise/);
    expect(ctx.db.select().from(users).all()).toHaveLength(0);
  });
});

describe("getCurrentUser", () => {
  it("creates a single user even when many requests arrive at once", async () => {
    vi.stubEnv("DATA_DIR", ctx.dir);
    const { getCurrentUser } = await import("../../src/db/users");

    const results = await Promise.all(
      Array.from({ length: 20 }, () => getCurrentUser()),
    );

    expect(new Set(results.map((u) => u.id)).size).toBe(1);
    expect(ctx.db.select().from(users).all()).toHaveLength(1);
  });
});
