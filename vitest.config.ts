import { defineConfig } from "vitest/config";

export default defineConfig({
  // Resolves "@/..." imports from tsconfig.json, as Next.js does.
  resolve: { tsconfigPaths: true },
  test: { include: ["tests/**/*.test.ts"] },
});
