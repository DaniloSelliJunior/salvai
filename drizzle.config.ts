import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "drizzle-kit";

// drizzle-kit reads .env by itself, before this file, and knows nothing of
// .env.local. So npm run db:migrate has Node read both first (the last file
// wins, and the environment wins over the files), the same order as the app:
// otherwise the migrations would go to one database and the app would open
// another. Running drizzle-kit directly skips that.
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
