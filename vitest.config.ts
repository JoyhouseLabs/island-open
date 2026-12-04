import { defineConfig } from "vitest/config";
// Every test under the client's source runs, in a directory that exists
// today or one a contributor adds tomorrow. The server repository's config
// lists the same folders: keep the two in step.
export default defineConfig({ test: { include: ["packages/**/*.test.ts", "apps/web/src/**/*.test.ts"] } });
