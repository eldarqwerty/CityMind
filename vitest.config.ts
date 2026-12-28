import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: { include: ["tests/sim/**/*.test.ts", "tests/api/**/*.test.ts"], /* one council session simulates hundreds of years, which takes 2-3 s of CPU */ testTimeout: 20_000 },
});
