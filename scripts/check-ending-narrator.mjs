// make check-ending-narrator [ARGS=dist]. Requires ffprobe.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join} from "node:path";

// Digests cover just the Opus packets within each transcribed George cue.
// Changes to the surrounding cast, effects or container metadata can pass independently.
// Both spare cuts use the same two yacht masters at different packet boundaries.
const party = "On Sundays, Léo took his friends out on the bay. Bruna brought the women from the club.";
const date = "Léo started dating Bruna, the lead singer at Pluma Dourada. For once, they got to dance to her song together.";
const approved = new Map([
  ["timeline.json " + party, "fb79367c6803e1aed6810e1e80363e1d29f364dfac2c571862f10bd96c98e1cb"],
  ["timeline.json " + date, "dd02b9bdf5caa622e0e7a43dd9942eeccfa4989bd6e396f9c20312972e185923"],
  ["gang-timeline.json " + party, "0b365cb793535e95eafe2268e832147142b4afc9c81062cb95ddced22400c1a9"],
  ["gang-timeline.json " + date, "80189cb6eb095bb56e52e945e96e7e8417eae6df7361cb7ee01ca09b47639f24"],
  ["That night, Tomé's bomb killed Léo. After the funeral Nando hung Léo's key by the door.", "2c824a89721924d31b3751c63fb94abe409da832e7cf4dade9318ffac28a8080"],
  ["Luana stayed with Tomé. Farofa was still tied up by the kennel.", "ff51b4b222bef28bcfedd3a3ea2fb3f5821759311f7b6957720baee51733ddc8"],
  ["Léo paid the ransom and got Farofa back. Luana chose to stay with Tomé.", "94154c141a2b603f0edbfb024d69543c567be4e67a5c14744dc4791dc68a06ce"],
  ["He paid a hundred thousand for a dog. He'd have paid it twice. Luana never came back down the hill.", "f14e1342e1ab17ce98428ba84aced467b1298413ea7c6211006caa0a4e0bad9b"],
  ["The hill never belonged to Tomé. It belonged to whoever sat in that chair.", "5df3f2f6dc65a1bded719ca598b2d64cf47a89369bd2f783f5a03c845043d849"],
  ["Luana waited for the last man to step back. Then she went to the chair.", "8e5a1d8bd6aec5d66bbebc32b620b2cd40bfb145abf9f73d075c755fb18c4a04"],
  ["For six months the two crews brought their money to the same table.", "c03d1b8cbf9a3dcf5bcdbdc63ff41dbd0101dbff86fc789b01e386279dfc8bbf"],
  ["Léo killed Aurélio and Valmir, the men who helped him take the hill. He kept their share.", "a4b477e34e86b2a4b69bd187dba42fd57c47b8670c07a2335f950b363e6cc806"],
  ["The following summer you could see half of Rio from Léo’s chair. Nobody came up to visit.", "7c394f7dc84fde1f69db46470848e4f915c68c085b9c2011359ab3591053cfae"],
  ["Luana got the boat. Léo kept the money. On his own terrace, he ate alone.", "16acc4edd949f883f5ddbabc01a7ec6f3e6587afbc69b39f54fa85573f5151fb"],
  ["Léo went up the hill for Farofa. He spared Tomé, sent Luana away, and made a deal with Aurélio to run the hill together.", "80e8ae0640d7a6f5576991b519f11df4e56ddc3b9d5d8ce81ffe417afb9eeb77"],
  ["Six months later, Tomé was still collecting. Now he brought the money to Léo, who gave Aurélio's crew their half.", "c0f018fc2c32b7c809b82c945d4ccbea6a5010c1b3a4b3f923c3f3d075477634"],
  ["Léo kept his deal with Aurélio. The people who helped him still had a place at his table.", "b57a44520740145c710a3245f3612314514d89032dac79f4e30164b57d10b17f"],
  ["A hill can be taken with a gun. It is kept with a table.", "f49ba1908b5e96d71e5709d0906190345b45b9efc35776ad049ae4c996ee4f95"],
  ["Ferraz called the raid a success. His report left Léo out. By midnight, Léo and Farofa were locked up at Posto Six.", "0f4fe9c608e03f4ee4ad9dff3abad34d6720d4dd3fec966465de1f4587ae7c1a"],
  ["Bastos kept Ícaro's folder, and the march was stopped. Tomé kept the hill. On the fifth, he paid Ferraz again.", "de8f356c869b94557fe004ab71bf36d474ebb598d5a7876e9e41c3ce87716f07"],
  ["Léo let Tomé live. He sent Luana down the hill and kept Farofa. Then Neblina told Tomé who he worked for now.", "53674e4042bbcc0169b31edf3b8ffd03b6fdbb78248dbaf867ad50c8a8fb5789"],
  ["Tomé still collected the money. Now he brought it to Léo, and every fifth Léo took Ferraz his share at the police station.", "8123375a5499c10ecaa8b2020b72c4907aae3dbf11fbcc1d7b458885b87cd602"],
  ["By the next summer, Léo was still carrying the envelope. At night, his friends came up to eat.", "33910aa1e5ce6029dbd4fa6dee3ec2b3d653e898337465a830ea551395df2b2e"],
  ["Farofa slept at Léo's side. Luana never came back. And on the fifth, Ferraz always knew who would knock.", "574bc932a03767b8907fa6450bb7ea7a69f2837d64ff5ab27e27eab8307b53a4"],
  ["Léo had killed Tomé. By supper, the Corujas and the Marimbondos were calling Léo boss. Both crews still had a claim on the money.", "3bf98453d78f5e147a3dc72f9f74953086566b212553513ae46328e0947950aa"],
  ["For six months, Léo and Neblina split the money down the middle. Four people still ate at the big table. Then Luana asked Léo for the other half.", "f949a5682e7e59964164b93d4485f4c1ca7f87fb869d4e67e5942ac4cc290cb8"],
  ["That night Léo went to Neblina's place. Tiziu let him in, the way he'd done a dozen times before.", "46eb1e838120ddcb9da4f40d5a835e64e9be3b0064a99f65655a0f828e6bde60"],
  ["Léo killed Tiziu and Neblina. He took their share. By the time he got back to the table, Nando was calling.", "79592f84d6d4c4a80ddc38d51cf66f7ded589a17a8678384efe30082a0ed5e5c"],
  ["By the next summer, only Léo and Luana still ate at that table. She wanted the yacht. He bought it for her.", "74baf8de9ad077a9db8f43d47eb0d2a5f27041f1d3ffacb086c95d6708bea6e0"],
  ["Luana stayed on the boat. Léo ate alone. Even Farofa kept to the doorway.", "8a757e3c4fe22fc6de0f5ccb34a459b4efe4bb03e437d06a43644d48a8d7b7ac"],
]);
const root = join(process.argv[2] ?? "public", "film/endings");
function verifyTimeline(filename, counts) {
  const {cuts} = JSON.parse(readFileSync(join(root, filename), "utf8"));
  for (const [id, count] of Object.entries(counts)) verifyCut(cuts,id,count,filename);
}
function verifyCut(cuts,id,count,filename) {
  const cut = cuts.find(item => item.id === id);
  assert.ok(cut, id);
  const rows = cut.lines.filter(line => line.who === "Narrator");
  assert.equal(rows.length, count, id);
  if (id === "rival-spare") {
    assert.deepEqual(cut.scenes.slice(-3).map(s => s.id), ["rival-black-fate", "gang-yacht-party", "gang-bruna-date"]);
    assert.equal(cut.music.until, undefined, "Keep the stereo score running through Bruna’s song");
    assert.deepEqual(rows.slice(-2).map(l => l.text), [party, date]);
    assert.ok(cut.duration - rows.at(-1).end >= 4, "Let the samba play after George finishes");
  }
  const {packets} = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "a:0", "-show_packets", "-show_entries", "packet=pts_time,data_hash",
    "-show_data_hash", "SHA256", "-of", "json", join(root, cut.audio),
  ], {encoding: "utf8", maxBuffer: 8 * 1024 * 1024}));
  for (const line of rows) {
    const scene = cut.scenes.find(s => s.start <= line.start && line.end <= s.end);
    assert.ok(scene, `Narration crosses a scene boundary at ${id} ${line.start}`);
    const balcony = id === "ransom" && line === rows.at(-1);
    const yacht = id === "rival-spare" && (line === rows.at(-2) || line === rows.at(-1));
    if (yacht) {
      assert.equal(scene.id, line.text === party ? "gang-yacht-party" : "gang-bruna-date");
      assert.ok(!scene.black && line.pt && line.end < scene.end);
    } else if (balcony) {
      assert.equal(scene.id, "ransom-home");
      assert.ok(!scene.black && scene === cut.scenes.at(-1));
    } else assert.ok(scene.black, `Narration must play entirely over black at ${id} ${line.start}`);
    if (scene.id === "rival-black-months") assert.equal(scene.cards?.[0]?.text, "SIX MONTHS LATER");
    if (scene.id === "rival-black-summer") assert.equal(scene.cards?.[0]?.text, "THE FOLLOWING SUMMER");
    // A time card holds through its narration. The LÉO and LUANA fate cards come when the Narrator has finished, or with him.
    const timeCards = (scene.cards ?? []).filter(card => !/^(LÉO|LUANA)\b/.test(card.text));
    if (timeCards.length) {
      assert.ok(timeCards.some(card => scene.start + card.at <= line.start &&
        scene.start + card.at + (card.length ?? 3) >= line.end), scene.id + " card ends during narration");
    }
    const digest = createHash("sha256");
    for (const packet of packets) {
      if (Number(packet.pts_time) >= line.start && Number(packet.pts_time) < line.end) {
        digest.update(Buffer.from(packet.data_hash.slice("SHA256:".length), "hex"));
      }
    }
    const key = yacht ? filename + " " + line.text : line.text;
    assert.equal(digest.digest("hex"), approved.get(key), scene.id + " differs from the selected George recording");
    approved.delete(key);
    console.log(`PASS ${scene.id} · George at ${line.start}–${line.end} s over ${yacht ? "the yacht" : balcony ? "the balcony" : "black"}`);
  }
}
verifyTimeline("timeline.json",{deadline: 2, ransom: 2, police: 2, "rival-kill": 6, "rival-spare": 6});
verifyTimeline("gang-timeline.json",{"rival-kill": 6, "rival-spare": 6});
assert.equal(approved.size, 0, "Missing approved narration");
