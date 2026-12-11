import { defineConfig, searchForWorkspaceRoot } from "vite";
import { createRequire } from "node:module";
import { dirname } from "node:path";
const pdfWorkers = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs"));
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), pdfWorkers] },
    port: 5178,
    strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:3001", ws: true } },
  },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        // PDF.js ships its worker as .mjs. A browser refuses to start a module
        // worker that is not served as JavaScript, and a static host that
        // follows nginx's default MIME table answers .mjs with a byte stream,
        // so such assets get a .js name.
        assetFileNames(info) {
          const name = info.names?.[0] ?? info.name ?? "";
          return name.endsWith(".mjs")
            ? "assets/[name]-[hash].js"
            : "assets/[name]-[hash][extname]";
        },
      },
    },
  },
});
