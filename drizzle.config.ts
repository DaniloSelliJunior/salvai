import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .env by itself; Node can (no extra dependency).
if (fs.existsSync(".env")) process.loadEnvFile(".env");

const dataDir = path.resolve(process.env.DATA_DIR ?? "./data");
// SQLite creates the file, not the folder.
fs.mkdirSync(dataDir, { recursive: true });

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  casing: "snake_case",
  dbCredentials: { url: path.join(dataDir, "salvai.db") },
});
