import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "dist-public");
const maxAssetBytes = 25 * 1024 * 1024;
const forbiddenSource = /\.(?:md|mdx|map|ts|tsx)$/i;
const privateLogSignature = "This is the append-only record for the jam entry.";

// Check source paths before Vite renames assets or inlines them into chunks.
const excludeReferences = {
  name: "exclude-local-driving-references",
  enforce: "pre",
  load(id) {
    if (id.replaceAll("\\", "/").includes("/src/gyms/driving/assets/ref/")) {
      this.error(`Local driving reference in public build: ${id}`);
    }
  },
};

async function validateAssets(directory, packageRoot) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const asset = relative(packageRoot, path);
    if (entry.name.startsWith(".") || forbiddenSource.test(entry.name)) {
      throw new Error(`Private source in the public package: ${asset}`);
    }
    if (entry.isDirectory()) {
      await validateAssets(path, packageRoot);
      continue;
    }
    if (!entry.isFile()) {
      throw new Error(`Expected a regular public asset: ${asset}`);
    }
    if ((await stat(path)).size > maxAssetBytes) {
      throw new Error(`Public asset exceeds the Cloudflare 25 MiB limit: ${asset}`);
    }
    if (/\.(?:html|js|json|txt)$/i.test(entry.name)) {
      const content = await readFile(path, "utf8");
      if (content.includes(privateLogSignature) || content.includes("sourceMappingURL=")) {
        throw new Error(`Private source embedded in the public package: ${asset}`);
      }
    }
  }
}

const staging = await mkdtemp(join(root, "node_modules", ".rio-public-"));
try {
  await build({
    root,
    configFile: join(root, "vite.review.config.ts"),
    plugins: [excludeReferences],
    mode: "public",
    publicDir: false,
    build: { outDir: staging, emptyOutDir: true, sourcemap: false },
  });
  execFileSync(process.execPath, [join(root, "scripts", "build-milestones.mjs"), staging], {
    cwd: root,
    stdio: "inherit",
  });
  await build({
    root,
    configFile: join(root, "vite.config.ts"),
    plugins: [excludeReferences],
    build: { outDir: join(staging, "play"), emptyOutDir: true, sourcemap: false },
  });
  for (const entry of ["index.html", "play/index.html", "devblog/index.html", "review/index.html", "gyms/combat/index.html", "gyms/combat/workshop/index.html", "gyms/driving/index.html"]) {
    if (!(await stat(join(staging, entry))).isFile()) {
      throw new Error(`Missing public entry: /${entry}`);
    }
  }
  await validateAssets(staging, staging);

  await rm(output, { recursive: true, force: true });
  await rename(staging, output);
  console.log("Public build ready in dist-public");
} finally {
  await rm(staging, { recursive: true, force: true });
}
