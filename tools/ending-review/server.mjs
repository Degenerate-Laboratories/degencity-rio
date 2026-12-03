import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, realpath, rename, unlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const site = await realpath(join(root, "review/endings"));
const storage = join(root, "artifacts/private-authoring/ending-review");
const database = join(storage, "feedback.json");
const conceptRoot = join(root, "artifacts/private-authoring/ending-concepts");
let catalogText, catalogIds;
async function currentSceneIds() {
  const text = await readFile(join(site, "scenes.json"), "utf8");
  if (text !== catalogText) {
    try {
      const catalog = JSON.parse(text);
      catalogIds = new Set(catalog.flatMap(ending => ending.scenes.map(scene => scene.id)));
      catalogText = text;
    } catch (error) {
      if (!catalogIds || !(error instanceof SyntaxError)) throw error;
    }
  }
  return catalogIds;
}
const videoExtensions = new Map([
  ["video/mp4", ".mp4"], ["video/webm", ".webm"], ["video/quicktime", ".mov"],
]);
const assetTypes = new Map([
  [".html", "text/html; charset=utf-8"], [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"], [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"], [".svg", "image/svg+xml"],
  [".jpg", "image/jpeg"], [".jpeg", "image/jpeg"], [".png", "image/png"],
  [".webp", "image/webp"], [".avif", "image/avif"], [".woff2", "font/woff2"],
  [".ogg", "audio/ogg"],
  [".wav", "audio/wav"],
  [".fountain", "text/plain; charset=utf-8"],
]);
const maxVideo = 300 * 1024 * 1024;
await mkdir(storage, { recursive: true });
let saved = {};
try { saved = JSON.parse(await readFile(database, "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; }

function problem(status, message) {
  return Object.assign(new Error(message), { status });
}

function publicScene(id) {
  const { clip, ...fields } = saved[id] ?? {};
  return { status: "unreviewed", notes: "", ...fields, video: Boolean(clip) };
}

// Queue the entire read/merge/write. A rename publishes a complete JSON document.
let pending = Promise.resolve();
function save(id, fields) {
  const result = pending.then(async () => {
    const previous = saved[id] ?? {};
    const next = { ...saved, [id]: { ...previous, ...fields } };
    const temp = database + ".tmp";
    await writeFile(temp, JSON.stringify(next, null, 2) + "\n");
    await rename(temp, database);
    saved = next;
    if (fields.clip && previous.clip) {
      // An already open reader can finish the old file.
      await unlink(join(storage, previous.clip.file)).catch(error => console.warn(error.message));
    }
    return publicScene(id);
  });
  pending = result.catch(() => {});
  return result;
}

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readConceptRecord() {
  try { return JSON.parse(await readFile(join(conceptRoot, "record.json"), "utf8")); }
  catch (error) {
    if (error.code === "ENOENT") return {};
    if (error instanceof SyntaxError) throw problem(503, "Concept art index is being updated");
    throw error;
  }
}

async function referenceSheet(entry) {
  const name = entry?.sourceRecord?.file;
  if (entry?.status !== "ready" || typeof name !== "string" || !/^[a-z0-9][a-z0-9_-]*\.jpe?g$/i.test(name)) return;
  const path = join(conceptRoot, "refs", name);
  try {
    if ((await lstat(path)).isFile()) return path;
  } catch (error) { if (error.code !== "ENOENT") throw error; }
}

// An unfinished export may already have a filename. Check the RIFF envelope and
// the image chunk before offering it to a reviewer. Metadata chunks can precede it.
async function isWebP(handle, size) {
  if (size < 26) return false;
  const bytes = Buffer.alloc(18);
  await handle.read(bytes, 0, 12, 0);
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP" ||
      bytes.readUInt32LE(4) !== size - 8) return false;
  let position = 12;
  let image = false;
  while (position + 8 <= size) {
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, position);
    if (bytesRead < 8) return false;
    const chunk = bytes.toString("ascii", 0, 4), length = bytes.readUInt32LE(4);
    position += 8 + length + (length % 2);
    if (position > size) return false;
    if (chunk === "VP8 ") {
      if (length < 10 || bytes.readUIntBE(11, 3) !== 0x9d012a) return false;
      image = true;
    }
    if (chunk === "VP8L") {
      if (length < 5 || bytes[8] !== 0x2f) return false;
      image = true;
    }
  }
  return image && position === size;
}

async function conceptFor(id, record) {
  const entry = record[id];
  if (entry?.status !== "ready") return;
  const path = join(conceptRoot, "images", id + ".webp");
  let file;
  try {
    file = await open(path, "r");
    const info = await file.stat();
    if (!info.isFile() || !await isWebP(file, info.size)) return;
    return {
      src: "/api/concept/" + encodeURIComponent(id),
      reference: await referenceSheet(entry) ? "/api/reference/" + encodeURIComponent(id) : undefined,
      revision: info.mtimeMs + "-" + info.size,
      service: entry.service, model: entry.model, location: entry.location, cast: entry.cast,
    };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  } finally { await file?.close(); }
}

async function readBody(req, limit, consume) {
  let size = 0;
  if (Number(req.headers["content-length"]) > limit) throw problem(413, "File or request too large");
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw problem(413, "File or request too large");
    await consume(chunk);
  }
  return size;
}

async function patchScene(req, id) {
  if (mediaType(req) !== "application/json") throw problem(415, "Use application/json");
  const chunks = [];
  await readBody(req, 512 * 1024, chunk => chunks.push(chunk));
  let fields;
  try { fields = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw problem(400, "Invalid JSON"); }
  if (!fields || Array.isArray(fields) || typeof fields !== "object") throw problem(400, "Expected an object");
  for (const [key, value] of Object.entries(fields)) {
    if (!["status", "notes", "script", "prompt"].includes(key) || typeof value !== "string") {
      throw problem(400, "Expected a text field named status, notes, script or prompt");
    }
    if (key === "status" && !["unreviewed", "changes", "approved"].includes(value)) {
      throw problem(400, "Unknown review status");
    }
  }
  return save(id, fields);
}

function mediaType(req) {
  return (req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
}

async function upload(req, id) {
  const type = mediaType(req);
  const extension = videoExtensions.get(type);
  if (!extension) throw problem(415, "Use an MP4, WebM or QuickTime movie");
  const file = randomUUID() + extension;
  const path = join(storage, file);
  const handle = await open(path, "wx");
  try {
    try {
      const size = await readBody(req, maxVideo, chunk => handle.writeFile(chunk));
      if (!size) throw problem(400, "Empty video");
    } finally { await handle.close(); }
    return await save(id, { clip: { file, type } });
  } catch (error) {
    await unlink(path);
    throw error;
  }
}

function videoRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2]) || !size) return;
  const first = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const last = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (first <= last && first >= 0 && first < size) return { start: first, end: last };
}

async function serveFile(req, res, path, type, ranges = false) {
  // Open before inspecting size so a concurrent replacement cannot change our file.
  const handle = await open(path, "r");
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw problem(404, "File not found");
    let range;
    if (ranges) {
      res.setHeader("Accept-Ranges", "bytes");
      if (req.headers.range) {
        range = videoRange(req.headers.range, info.size);
        if (!range) {
          res.setHeader("Content-Range", "bytes */" + info.size);
          throw problem(416, "Range outside file");
        }
        res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
      }
    }
    res.writeHead(range ? 206 : 200, {
      "Content-Type": type, "Content-Length": range ? range.end - range.start + 1 : info.size,
    });
    if (req.method === "HEAD") res.end();
    else await pipeline(handle.createReadStream({ ...range, autoClose: false }), res);
  } finally { await handle.close(); }
}

async function route(req, res) {
  const { host, origin } = req.headers;
  const port = req.socket.localPort;
  if (host !== "localhost:" + port && host !== "127.0.0.1:" + port) throw problem(403, "Local access only");
  const read = req.method === "GET" || req.method === "HEAD";
  if (!read && ((origin && origin !== "http://" + host) || req.headers["sec-fetch-site"] === "cross-site")) {
    throw problem(403, "Review changes must originate on this site");
  }
  const url = new URL(req.url, "http://" + host);
  const pathname = decodeURIComponent(url.pathname);
  const sceneIds = pathname.startsWith("/api/") ? await currentSceneIds() : undefined;
  if (pathname === "/api/feedback" && req.method === "GET") {
    return json(res, 200, Object.fromEntries([...sceneIds].map(id => [id, publicScene(id)])));
  }
  if (pathname === "/api/concepts" && req.method === "GET") {
    const record = await readConceptRecord();
    const entries = await Promise.all([...sceneIds].map(async id => [id, await conceptFor(id, record)]));
    return json(res, 200, Object.fromEntries(entries.filter(([, concept]) => concept)));
  }
  const api = /^\/api\/(feedback|video|concept|reference)\/([^/]+)$/.exec(pathname);
  if (api) {
    const [, kind, id] = api;
    if (!sceneIds.has(id)) throw problem(404, "Unknown scene");
    if (kind === "reference" && read) {
      const record = await readConceptRecord();
      const source = await referenceSheet(record[id]);
      if (!source) throw problem(404, "No reference sheet for this scene");
      return serveFile(req, res, source, "image/jpeg");
    }
    if (kind === "concept" && read) {
      if (!await conceptFor(id, await readConceptRecord())) throw problem(404, "No concept art for this scene");
      return serveFile(req, res, join(conceptRoot, "images", id + ".webp"), "image/webp");
    }
    if (kind === "feedback" && req.method === "PATCH") return json(res, 200, await patchScene(req, id));
    if (kind === "video" && req.method === "PUT") return json(res, 200, await upload(req, id));
    if (kind === "video" && read) {
      const clip = saved[id]?.clip;
      if (!clip) throw problem(404, "No video for this scene");
      return serveFile(req, res, join(storage, clip.file), clip.type, true);
    }
    throw problem(405, "Method not allowed");
  }
  if (pathname.startsWith("/api/")) throw problem(404, "Unknown review endpoint");
  if (!read) throw problem(405, "Method not allowed");
  if (pathname === "/ending-audio.json") {
    try { return await serveFile(req, res, join(site, "ending-audio.json"), assetTypes.get(".json")); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      return json(res, 200, { cuts: [] });
    }
  }
  const path = await realpath(resolve(site, "." + (pathname.endsWith("/") ? pathname + "index.html" : pathname)));
  if (!path.startsWith(site + sep)) throw problem(404, "File not found");
  const type = assetTypes.get(extname(path).toLowerCase()) ?? "application/octet-stream";
  return serveFile(req, res, path, type, type.startsWith("audio/"));
}

const server = createServer((req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  route(req, res).catch(error => {
    if (res.headersSent || res.destroyed) return;
    req.resume();
    const missing = error.code === "ENOENT" || error.code === "ENOTDIR";
    const status = error.status ?? (missing ? 404 : error instanceof URIError ? 400 : 500);
    if (status === 500) console.error(error);
    json(res, status, status === 500 ? { error: "Review storage unavailable" } :
      { error: missing ? "File not found" : error.message });
  });
});
server.listen(Number(process.env.PORT ?? 4389), "127.0.0.1", () => {
  console.log("Ending review available at http://127.0.0.1:" + server.address().port + "/");
});
