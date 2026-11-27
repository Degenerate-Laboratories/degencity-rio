import { defineConfig } from "vite";
// @ts-expect-error a plain JS module shared with the edge worker
import { devRooms } from "./scripts/dev-rooms.mjs";

const hiddenDocument = "\0review:private-document";

// `/gyms/driving` without its trailing slash would otherwise fall back to the game's own page.
const gymSlash = (req: { url?: string }, res: { writeHead(code: number, headers: Record<string, string>): void; end(): void }, next: () => void) => {
  const [path, query] = (req.url ?? "").split("?");
  if (!/^\/(gyms\/[\w-]+|gyms\/combat\/workshop|review)$/.test(path)) return next();
  res.writeHead(302, { Location: path + "/" + (query ? "?" + query : "") });
  res.end();
};
const slashPlugin = {
  name: "gym-trailing-slash",
  configureServer(server: { middlewares: { use(fn: typeof gymSlash): void } }) { server.middlewares.use(gymSlash); },
  configurePreviewServer(server: { middlewares: { use(fn: typeof gymSlash): void } }) { server.middlewares.use(gymSlash); },
};

export default defineConfig(({ mode }) => ({
  base: "./",
  publicDir: false,
  plugins: [slashPlugin, devRooms(), ...(mode === "public" ? [{
    name: "public-review-documents",
    enforce: "pre",
    resolveId(source: string) {
      if (source.endsWith(".md?url")) return hiddenDocument;
    },
    load(id: string) {
      if (id === hiddenDocument) return 'export default "";';
    },
  }] : [])],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  build: {
    assetsInlineLimit: 0,
    outDir: "dist-review",
    rolldownOptions: {
      input: ["review/index.html", "gyms/combat/index.html", "gyms/combat/workshop/index.html", "gyms/driving/index.html"],
    },
  },
}));
