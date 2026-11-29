import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["packages/**/*.test.ts", "apps/web/src/animals/*.test.ts", "apps/web/src/presence/*.test.ts", "apps/web/src/study/*.test.ts"] } });
