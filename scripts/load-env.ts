import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// The settings of the hand-run scripts (ai:check, ai:measure), in the same
// order as Next: the environment wins, then .env.local, then .env. Values go
// only into process.env; nothing here prints them.
export function loadEnvFiles() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    for (const [name, value] of Object.entries(parseEnv(readFileSync(file, "utf8")))) {
      if (process.env[name] === undefined) process.env[name] = value;
    }
  }
}
