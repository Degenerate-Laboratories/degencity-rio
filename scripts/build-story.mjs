// Compiles game-content/story/screenplay.md into src/story/acts/act-<n>.json, one ActScript (src/story/types.ts)
// per act that has line rows. `--check` writes nothing and fails if a file on disk is out of date.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = "game-content/story/screenplay.md";
const check = process.argv.includes("--check");
const modes = ["STORY", "RIDE", "DRIVE", "PLAY", "MISSION"];
const numerals = { I: 1, V: 5, X: 10 };

const fail = (line, message) => {
  console.error(`${source}:${line}: ${message}`);
  process.exit(1);
};
const roman = (text) => [...text].reduce((sum, letter, i) => {
  const value = numerals[letter];
  return sum + (value < (numerals[text[i + 1]] ?? 0) ? -value : value);
}, 0);
const plain = (text) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|`/g, "").trim();

const acts = [];
const seen = new Set();
let act;
let scene;
// The line a scene heading was on, until its mode line has been read.
let heading = 0;

readFileSync(root + source, "utf8").split(/\r?\n/).forEach((raw, index) => {
  const line = raw.trim();
  const at = index + 1;
  if (!line) return;

  if (heading) {
    const slug = line.match(/^\*\*([A-Z]+) · (.+)\*\*$/);
    if (!slug || !modes.includes(slug[1])) fail(heading, `scene ${scene.id} has no mode line (${modes.join(", ")})`);
    scene.mode = slug[1];
    scene.slug = slug[2];
    heading = 0;
    return;
  }

  if (line.startsWith("## ")) {
    // The prologue is act 0: `## PROLOGUE · Title`, scenes 0.01 on.
    const title = line.match(/^## (?:ACT ([IVX]+)|PROLOGUE) · (.+)$/);
    act = title ? { act: title[1] ? roman(title[1]) : 0, title: title[2], scenes: [] } : undefined;
    if (act) acts.push(act);
    scene = undefined;
    return;
  }
  if (!act) return;

  if (line.startsWith("### ")) {
    const title = line.match(/^### (\d+\.\d+) · (.+)$/);
    if (!title) fail(at, "a scene heading is `### 1.04 · Title`");
    scene = { id: title[1], title: title[2], mode: "", slug: "", rows: [] };
    act.scenes.push(scene);
    heading = at;
    return;
  }
  if (!scene || !/^[-*+] /.test(line)) return;

  const spoken = line.match(/^- `(\d+\.\d+\.\d+)([wlc])?` ([^(:`]+?)(?: \(([^)]*)\))?:(?: (.+))?$/);
  if (spoken) {
    const [, id, take, speaker, direction = "", text = ""] = spoken;
    if (!id.startsWith(scene.id + ".")) fail(at, `line ${id} is in scene ${scene.id}`);
    if (seen.has(id + (take ?? ""))) fail(at, `line ${id}${take ?? ""} is written twice`);
    seen.add(id + (take ?? ""));
    const channel = direction.match(/(?:^|[\s,])(PHONE|RADIO|TAPE|O\.S\.)(?=$|[\s,])/)?.[1];
    const note = channel ? direction.replace(channel, "").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s*,\s*,/g, ",") : direction;
    scene.rows.push({
      kind: "line", id, speaker,
      ...(note && { note }), ...(channel && { channel }),
      text,
      ...(take && { take }),
    });
    return;
  }

  const event = line.match(/^- EVENT `([^`]+)`(?: · (.+))?$/);
  if (event) {
    const [, name, prose = ""] = event;
    const colon = name.indexOf(":");
    const strong = prose.match(/\*\*(.+?)\*\*/)?.[1];
    scene.rows.push({
      kind: "event",
      family: colon < 0 ? name : name.slice(0, colon),
      ...(colon >= 0 && { arg: name.slice(colon + 1) }),
      note: plain(prose),
      ...(strong && { strong: plain(strong) }),
    });
    return;
  }

  fail(at, `neither a line row nor an EVENT row: ${line}`);
});
if (heading) fail(heading, `scene ${scene.id} has no mode line (${modes.join(", ")})`);

let stale = 0;
for (const script of acts) {
  const rows = script.scenes.flatMap((each) => each.rows);
  const lines = rows.filter((row) => row.kind === "line").length;
  if (!lines) continue;
  const file = `src/story/acts/act-${script.act}.json`;
  const json = JSON.stringify(script, null, 2) + "\n";
  const current = existsSync(root + file) && readFileSync(root + file, "utf8") === json;
  if (!current && check) stale += 1;
  if (!current && !check) {
    mkdirSync(root + "src/story/acts", { recursive: true });
    writeFileSync(root + file, json);
  }
  const state = current ? "up to date" : check ? "OUT OF DATE, run `make story`" : "written";
  console.log(`${file}: ${script.scenes.length} scenes, ${lines} lines, ${rows.length - lines} events (${state})`);
}
if (stale) process.exit(1);
