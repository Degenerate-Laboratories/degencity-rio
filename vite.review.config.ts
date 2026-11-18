import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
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
});
