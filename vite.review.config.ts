import { defineConfig } from "vite";

const hiddenDocument = "\0review:private-document";

export default defineConfig(({ mode }) => ({
  base: "./",
  publicDir: false,
  plugins: mode === "public" ? [{
    name: "public-review-documents",
    enforce: "pre",
    resolveId(source) {
      if (source.endsWith(".md?url")) return hiddenDocument;
    },
    load(id) {
      if (id === hiddenDocument) return 'export default "";';
    },
  }] : [],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  build: {
    assetsInlineLimit: 0,
    outDir: "dist-review",
    rolldownOptions: {
      input: "review/index.html",
    },
  },
}));
