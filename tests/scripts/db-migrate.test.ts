import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

// The real `npm run db:migrate`, in a copy of what it needs inside a new
// folder, with invented env files: it must open the same database as the app.
const repository = process.cwd();
let folder: string;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "salvai-migrate-"));
  for (const item of ["package.json", "tsconfig.json", "drizzle.config.ts", "src/db", "src/domain"])
    fs.cpSync(path.join(repository, item), path.join(folder, item), { recursive: true });
  fs.symlinkSync(path.join(repository, "node_modules"), path.join(folder, "node_modules"));
});
afterEach(() => fs.rmSync(folder, { recursive: true }));

function migrate(environment: Record<string, string> = {}) {
  const env = { ...process.env, ...environment };
  if (!environment.DATA_DIR) delete env.DATA_DIR;
  const run = spawnSync("npm", ["run", "-s", "db:migrate"], { cwd: folder, env, encoding: "utf8" });
  expect(run.status, run.stderr).toBe(0);
  const made = fs.readdirSync(folder).filter((name) => fs.existsSync(path.join(folder, name, "salvai.db")));
  for (const name of made) fs.rmSync(path.join(folder, name), { recursive: true });
  return made;
}

it("the environment wins, then .env.local, then .env, then data/", { timeout: 60_000 }, () => {
  expect(migrate()).toEqual(["data"]);
  fs.writeFileSync(path.join(folder, ".env"), "DATA_DIR=./from-env\n");
  expect(migrate()).toEqual(["from-env"]);
  fs.writeFileSync(path.join(folder, ".env.local"), "DATA_DIR=./from-local\n");
  expect(migrate()).toEqual(["from-local"]);
  expect(migrate({ DATA_DIR: "./from-environment" })).toEqual(["from-environment"]);
});
