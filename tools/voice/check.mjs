import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { endingCutIds } from "../../src/campaign/ending-cuts.ts";
import {
  deliveryOffers, deliveryReplies, garageReplies, groupShoutLines, hotlineReply, lawyerReplies,
  shoutLines, taxiReply, voicemailNames, voicemailReply, witnessReply,
} from "../../src/content/city-dialogue.ts";
import { givers, jobHandover, jobRefusal, jobs } from "../../src/content/jobs.ts";

process.chdir(fileURLToPath(new URL("../../", import.meta.url)));
const read = path => JSON.parse(readFileSync(path, "utf8"));
const bank = "public/sound";
const campaign = read("src/campaign/voice-index.json");
const indexed = new Set(Object.values(campaign).map(([file]) => file));
for (const file of readdirSync(`${bank}/campaign`)) {
  if (file.endsWith(".ogg") && !indexed.has(file)) throw Error(`Unindexed campaign recording: ${file}`);
}
for (const file of indexed) {
  if (!hasOgg(`${bank}/campaign`, file)) throw Error(`Missing campaign recording: ${file}`);
}
const story = read(`${bank}/story/manifest.json`);
const street = read(`${bank}/lines/manifest.json`);
const filmFolder = "public/film/endings";
const totals = new Map();
const gaps = [];
let examined = 0;
let missingCast = 0;

function hasTake(folder, entry) {
  return entry && Number.isFinite(entry[1]) && entry[1] > 0 && hasOgg(folder, entry[0]);
}

function hasOgg(folder, filename) {
  if (!filename?.endsWith(".ogg")) return false;
  try {
    return readFileSync(join(folder, filename)).toString("ascii", 0, 4) === "OggS";
  } catch {
    return false;
  }
}

function line(surface, who, words, recorded, allowedReason) {
  const count = totals.get(who) ?? { total: 0, missing: 0 };
  totals.set(who, count);
  count.total++;
  examined++;
  if (recorded) return;
  count.missing++;
  if (!allowedReason) missingCast++;
  gaps.push(`${surface} · ${who} · ${words} (${allowedReason ?? "missing cast take"})`);
}

const campaignLines = JSON.parse(execFileSync(process.execPath, ["tools/voice/campaign-lines.mjs"], { encoding: "utf8" }));
if (!campaignLines.length) throw Error("No campaign dialogue extracted.");
for (const { who, text } of campaignLines) {
  line("Campaign and calls", who, text, hasTake(`${bank}/campaign`, campaign[`${who}|${text}`]));
}

const prologue = read("src/story/acts/act-0.json").scenes.flatMap(scene => scene.rows).filter(row => row.kind === "line");
if (!prologue.length) throw Error("No prologue dialogue found.");
const title = text => text[0] + text.slice(1).toLowerCase();
for (const row of prologue) {
  const take = story[row.id];
  const current = take?.[2] === row.speaker && take[3] === row.text;
  line(`Prologue ${row.id}`, title(row.speaker), row.text, current && hasTake(`${bank}/story`, take));
}

const { cuts } = read(`${filmFolder}/timeline.json`);
if (cuts.length !== endingCutIds.length || endingCutIds.some(id => !cuts.some(cut => cut.id === id && cut.lines.length))) {
  throw Error("Ending timeline is missing a cut or its lines.");
}
for (const cut of cuts) {
  const mix = hasTake(filmFolder, [cut.audio, cut.duration]);
  for (const { who, text, awaitingVoice, start, end } of cut.lines) {
    const timed = start >= 0 && end > start && end <= cut.duration;
    line(cut.id, who, text, mix && timed && !awaitingVoice);
  }
}

const cityPhones = {
  Beto: Object.values(garageReplies),
  "Dona Célia": Object.values(lawyerReplies),
  "Táxi Mar Azul": [taxiReply],
  "Disque-Bagunça": [hotlineReply],
  ...Object.fromEntries(voicemailNames.map(name => [name, [voicemailReply(name)]])),
};
for (const [who, replies] of Object.entries(cityPhones)) {
  for (const [text] of replies) {
    line("City phone", who, text, hasTake(`${bank}/lines`, street[`${who}: ${text}`]));
  }
}

const jobCaptions = new Set();
for (const job of jobs) {
  const giver = givers.find(entry => entry.id === job.giver).name;
  jobCaptions.add(jobRefusal(giver)[0]);
  for (const [caption] of [...job.open, ...job.close]) jobCaptions.add(caption);
  if ("who" in job.task && job.task.who) {
    const recipient = givers.find(entry => entry.id === job.task.who).name;
    jobCaptions.add(jobRefusal(recipient)[0]);
    jobCaptions.add(jobHandover(recipient, giver)[0]);
  }
}
for (const caption of jobCaptions) {
  const prefix = caption.indexOf(": ");
  line("Street job", title(caption.slice(0, prefix)), caption.slice(prefix + 2), hasTake(`${bank}/lines`, street[caption]));
}
for (const [text] of Object.values(deliveryReplies)) {
  line("Farol do Lido", "Gerente Duda", text, hasTake(`${bank}/lines`, street[`Gerente Duda: ${text}`]));
}
for (const offer of Object.values(deliveryOffers)) {
  const [text] = offer("<pickup street>", "<drop-off street>", "<pay>");
  line("Farol do Lido", "Gerente Duda", text, false, "caption with generated streets and pay");
}
const [witness] = witnessReply;
line("Witness call", "Street witness", witness, hasTake(`${bank}/lines`, street[witness]), "uncast");

// City panic routes ambient barks to street or beach voices. The heat system uses only the cop group.
const shoutBank = `${bank}/voice`;
const shoutTakes = read(`${shoutBank}/manifest.json`);
const { cop, ...streetBarks } = shoutLines;
for (const [group, who, kinds] of [
  ["street", "Street crowd", streetBarks],
  ["beach", "Beach crowd", groupShoutLines.beach],
  ["police", "Patrol officer", { cop }],
]) {
  const allowed = Object.hasOwn(shoutTakes, group) ? undefined : "uncast";
  for (const [kind, texts] of Object.entries(kinds)) {
    texts.forEach((text, i) => line(`Ambient bark / ${kind}`, who, text,
      hasOgg(shoutBank, shoutTakes[group]?.[kind]?.[i]), allowed));
  }
}

const encounterFolder = "public/campaign";
const { encounters } = read(`${encounterFolder}/index.json`);
for (const encounter of encounters) {
  const path = join(encounterFolder, encounter.chapter);
  const cue = read(path).lines.find(row => row.id === encounter.line);
  line("Street encounter", cue?.speaker ?? encounter.actor,
    cue?.captions.map(caption => caption.text).join(" ") || encounter.line,
    hasTake(dirname(path), cue && [cue.audio, cue.duration]));
}

for (const [who, { missing, total }] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
  console.log(`${who} · ${missing} unvoiced / ${total}`);
}
for (const gap of gaps) console.log(gap);
console.log(`${examined - gaps.length} / ${examined} voiced · ${missingCast} cast takes missing · ${gaps.length - missingCast} documented caption-only or uncast lines`);
if (missingCast) process.exitCode = 1;
