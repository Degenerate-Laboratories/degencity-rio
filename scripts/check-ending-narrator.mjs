// make check-ending-narrator [ARGS=dist]. Requires ffprobe.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join} from "node:path";

// Digests cover just the Opus packets within each transcribed George cue.
// Changes to the surrounding cast, effects or container metadata can pass independently.
const approved = new Map([
  ["After they buried Léo, Nando hung his key by the door. It’s still there.", "b8dc10314c8a03c29dc197cf37f245f9ff8374a6544cadc2a517c123326411fb"],
  ["Luana stayed on the hill. She never asked what happened at the kiosk.", "bfb5442764934d26332e5f0d7200fb9374a2f7cc40cd76ff431f76ab43e1d157"],
  ["Down on the street, you could still hear the music.", "8f734db1cde9baf09a8023e89e8fb8577ea0502e9b9f12ebf0e92a26a1f2b048"],
  ["He paid a hundred thousand for a dog. He'd have paid it twice. Luana never came back down the hill.", "2b59fad0d2b0a86a58f3196ba64774f60c9096844253483e636ddfd65f03dccb"],
  ["Ferraz called the raid a success. Léo’s name didn’t make the report.", "760b34594ca4c7af727802ef742c61cb7071a8ad6dda7baed0af835c76a40bf2"],
  ["On the fifth, the envelope came just like always.", "fb2becf0c680113c53a7970029829fd57f06c3f00132702c14a6164b367f12a6"],
  ["The hill never belonged to Tomé. It belonged to whoever sat in that chair.", "29dd05e0cf36d1c999c5bb02c3c18dde08dd0d71ef5c3aca4f12a0adbc9eadea"],
  ["Luana waited for the last man to step back. Then she went to the chair.", "5c7072d64b82ea969659f90b9528d6109dc4083ccacfc128c619c5de4dc1e430"],
  ["For six months the two crews brought their money to the same desk.", "13973f7ea6bd54632eb64451b5a9e67be11979c34665790fa7590817331ae668"],
  ["Three places set. By morning there was nobody left to clear the table.", "f3b08b7639533e269c6cb151e0bc4a53bf02b4f22ceee923155415f10187361e"],
  ["The following summer you could see half of Rio from Léo’s chair. Nobody came up to visit.", "7c8786a3bc6956971bdbbc4b0b71e641617dd701abeef637abd69e4d3efc1a85"],
  ["Léo took Farofa back down the hill. He left the light on in Santa Marta.", "c29972396d5a72afb387abaa97a18b634fb5d6ec8a5a3d25d11e73cfc44bccbc"],
]);
const root = join(process.argv[2] ?? "public", "film/endings");
const {cuts} = JSON.parse(readFileSync(join(root, "timeline.json"), "utf8"));
for (const [id, count] of Object.entries({deadline: 2, ransom: 2, police: 2, "rival-kill": 5, "rival-spare": 1})) {
  const cut = cuts.find(item => item.id === id);
  assert.ok(cut, id);
  const rows = cut.lines.filter(line => line.who === "Narrator");
  assert.equal(rows.length, count, id);
  const {packets} = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "a:0", "-show_packets", "-show_entries", "packet=pts_time,data_hash",
    "-show_data_hash", "SHA256", "-of", "json", join(root, cut.audio),
  ], {encoding: "utf8", maxBuffer: 8 * 1024 * 1024}));
  for (const line of rows) {
    const scene = cut.scenes.find(s => s.start <= line.start && line.end <= s.end);
    assert.ok(scene, `Narration crosses a scene boundary at ${id} ${line.start}`);
    const balcony = id === "ransom" && line === rows.at(-1);
    if (balcony) {
      assert.equal(scene.id, "ransom-home");
      assert.ok(!scene.black && scene === cut.scenes.at(-1));
    } else assert.ok(scene.black, `Narration must play entirely over black at ${id} ${line.start}`);
    if (scene.id === "rival-black-months") assert.equal(scene.cards?.[0]?.text, "SIX MONTHS LATER");
    if (scene.id === "rival-black-summer") assert.equal(scene.cards?.[0]?.text, "THE FOLLOWING SUMMER");
    if (scene.cards?.length) {
      assert.ok(scene.cards.some(card => scene.start + card.at <= line.start &&
        scene.start + card.at + (card.length ?? 3) >= line.end), scene.id + " card ends during narration");
    }
    const digest = createHash("sha256");
    for (const packet of packets) {
      if (Number(packet.pts_time) >= line.start && Number(packet.pts_time) < line.end) {
        digest.update(Buffer.from(packet.data_hash.slice("SHA256:".length), "hex"));
      }
    }
    assert.equal(digest.digest("hex"), approved.get(line.text), scene.id + " differs from the selected George recording");
    approved.delete(line.text);
    console.log(`PASS ${scene.id} · George at ${line.start}–${line.end} s over ${balcony ? "the balcony" : "black"}`);
  }
}
assert.equal(approved.size, 0, "Missing approved narration");
