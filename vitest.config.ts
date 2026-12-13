import { defineConfig } from "vitest/config";

export default defineConfig({
  // Resolves "@/..." imports from tsconfig.json, as Next.js does.
  resolve: { tsconfigPaths: true },
  // Node by default; component tests ask for jsdom in their first line.
  test: { include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"] },
});
