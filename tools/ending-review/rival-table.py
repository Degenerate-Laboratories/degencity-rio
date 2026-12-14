"""Record and cut the two rival ending films, "The long table" and "The chair" (docs/ENDINGS.md).

This first pass also supplies the recording helpers for the current narrated cuts.
Use make rival-table ARGS=--plan to check the current edit.

A line the shipped cut already had is lifted from that mix as it was (a private copy of the mix is kept the first time
this runs). A new line is spoken by the speaker's cast voice: ElevenLabs for Léo, Luana, Tomé, Nando and the Narrator,
Pioneer for Seu Aurélio. Every new take is transcribed and kept only if the words came back, then levelled to the
lines beside it. Masters and the record of every request stay in
artifacts/private-authoring/voices/ending-review/rival-table/. The game gets one mono Opus mix per cut in
public/film/endings/audio/ and the two cuts in public/film/endings/timeline.json; the stage for each scene id is
src/campaign/rival-epilogue.ts.
"""
import datetime
import hashlib
import json
import math
import shutil
import subprocess
import sys
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/voice"))
import story
from shouts import heard, plain

GAME, CAST = ROOT / "public/film/endings", ROOT / "artifacts/private-authoring/voices"
WORK = CAST / "ending-review/rival-table"
RATE = 48000
N = "Narrator"
# (speaker, caption, direction). A direction marks a line recorded here; without one the line is lifted from the shipped mix.
# A scene: id, what the stage shows, lines, then seconds of picture before the first line, after the last, and options.
# The leads and gaps follow the timed beats in src/campaign/rival-epilogue.ts (walks, the hand-over, Farofa, the mirror).
CUTS = {
    "rival-spare": ("The Long Table", {"id": "ending-rival-spare", "src": "music/ending-rival-spare.ogg", "scene": "rival-black-hill", "at": 0}, [
        ("rival-black-hill", "The hill, that evening.", [(N, "He went up that hill for a dog.", "measured")], 1.2, 1.6, {"black": True, "card": "ALTO DA CORUJA · THAT EVENING"}),
        ("rival-spare-yard", "The Corujas lower their guns. Léo takes the big chair and Farofa jumps up beside him.", [
            ("Tomé", "Guns down. You heard the boss.", "calling out across a yard, flat, beaten"),
            ("Seu Aurélio", "Two hills, one table. Sit, rapaz.", "")], 2.2, 4.2, {}),
        ("rival-black-months", "Six months of collections.", [], 0, 4, {"black": True, "card": "SIX MONTHS LATER"}),
        ("rival-spare-party", "Léo holds the pool party. Tomé walks up with the week's envelope.", [
            ("Tomé", "Boss. Leme, Chapéu and the kiosks. It’s all there.", "respectful, a little out of breath"),
            ("Léo", "Half goes to Seu Aurélio’s boys. Then get a drink, Tomé.", "relaxed, generous, in charge"),
            ("Tomé", "Sim, chefe.", "quietly, obedient")], 3.3, 2.8, {}),  # he arrives at 3.15 and hands the envelope over at 8
        ("rival-black-summer", "A year on the hill.", [], 0, 4, {"black": True, "card": "THE FOLLOWING SUMMER"}),
        ("rival-spare-table", "Seven at the table. Nando arrives with his bag.", [
            ("Nando", "Irmão! You own a hill and I still ride the bus?", "calling out, laughing, teasing"),
            ("Léo", "Sit down, Nando. That chair’s had your name on it all year.", "warm, laughing")], 2.4, 2.8, {}),
        ("rival-black-years", "Years at the table.", [], 0, 4, {"black": True, "card": "YEARS LATER"}),
        ("rival-spare-feast", "Every chair is taken. Farofa sleeps with his head on Léo's knee.", [
            ("Seu Aurélio", "To the roof that doesn’t leak!", ""),
            ("Léo", "To the table. May it never get smaller.", "warm, raising a toast")], 2.6, 10.9, {"after": ("laughter", .15)}),  # the hold runs to the score's last chord
        ("rival-black-fate", "Léo and Luana’s fates.", [(N, "A hill can be taken with a gun. It is kept with a table.", "measured")], 1, 6.4,
         {"black": True, "fates": ["LÉO · Boss of two hills. He never eats alone.", "LUANA · She left that night with the chain."]}),
    ]),
    "rival-kill": ("The Chair", {"id": "ending-rival-kill", "src": "music/ending-rival-kill.ogg", "scene": "rival-black-table", "at": 0}, [
        ("rival-pool-fall", "Léo fires. Tomé falls.", [], 0, 10, {"clip": "../cutscenes/pool-fall.mp4"}),
        ("rival-yard", "At the shot the Corujas lower their guns. Valmir and Aurélio hold the terrace.", [("Seu Aurélio", "Easy, Valmir. They’ve put their guns down.", None)], 2.4, 1.2, {}),
        ("rival-black-chair", "The hill, that night.", [(N, "The hill never belonged to Tomé. It belonged to whoever sat in that chair.", None)], .6, 1.2, {"black": True, "card": "ALTO DA CORUJA · THAT NIGHT"}),
        ("rival-inherits", "Léo sits in Tomé's chair at the head of the table. Six places. Farofa lies at his feet.", [
            ("Léo", "You used to bring him the keys. Bring them to me.", None),
            ("Seu Aurélio", "You have my word, Léo. My men and the Corujas both answer to you now.", None)], 2, 1.6, {}),
        ("rival-black-luana", "Luana crosses the terrace.", [(N, "Luana waited for the last man to step back. Then she went to the chair.", None)], .5, .9, {"black": True}),
        ("rival-shoulder", "Luana puts her hand on Léo's shoulder at the chair.", [
            ("Luana", "Up here I can sleep with the window open.", None),
            ("Léo", "If it was still him in this chair, you’d be standing there just the same.", None)], 2.7, 1.6, {}),  # she reaches the chair at 2.65
        ("rival-black-months", "Six months of collections.", [(N, "For six months the two crews brought their money to the same table.", "measured")], .6, 1.1, {"black": True, "card": "SIX MONTHS LATER"}),
        ("rival-money", "Luana counts the two shares onto the table. Farofa has moved under the far end.", [("Luana", "Aurélio’s crew keeps half of what comes up that hill. I want more, Léo.", None)], 2, 2, {}),
        ("rival-supper", "Aurélio and Valmir come up to eat. Four at the table.", [("Seu Aurélio", "Valmir, slide over. He’s eating with us.", None)], 2, 1.4, {}),
        ("rival-decision", "Léo watches them eat.", [("Léo", "He fed me when I had nothing. And now I want his half, too.", None)], 1.4, 1.4, {}),
        ("rival-betrayal", "Aurélio pours three glasses. Under the table Farofa flinches twice and backs away to the door.", [], 0, 9, {"sounds": [("shot", 2.85), ("shot", 3.55)]}),  # Farofa flinches at 2.875 and 3.58
        ("rival-black-table", "The table, the next morning.", [(N, "Three places set. By morning there was nobody left to clear the table.", None)], .7, 1.2, {"black": True}),
        ("rival-takeover", "Two empty chairs and spilled glasses. Léo calls Nando.", [
            ("Léo", "They ate at my table yesterday.", "quietly, disbelieving"),
            ("Nando", "Six months, Léo. Now you remember my number?", None),
            ("Nando", "Aurélio and Valmir went up that hill with you. Tell me you didn’t kill them.", None),
            ("Léo", "I did, Nando.", None),
            ("Nando", "Then what are you calling me for?", None)], 1.6, 2.6, {"gap": 1}),  # the phone is at his ear from 4.4
        ("rival-black-summer", "A year alone on the hill.", [(N, "The following summer you could see half of Rio from Léo’s chair. Nobody came up to visit.", None)], .7, 1.2, {"black": True, "card": "THE FOLLOWING SUMMER"}),
        ("rival-mirror", "Two at the long table, far apart, her end covered in opened gifts. Then Luana at the mirror. Farofa lies by the door.", [
            ("Luana", "The boat next, Léo. I want the boat.", "cold, bored, not looking up"),
            ("Luana", "Léo? Come do this clasp for me.", None)], 1, 2.6, {"gap": 3.1}),  # she stands at 4.35 and is at the mirror by 6.75
        ("rival-chair", "Léo alone at the head of the empty table. Farofa will not come up.", [
            ("Léo", "Come on, Farofa. There’s room up here.", None),
            ("Léo", "All right, boy. Stay there.", None)], .7, 5.5, {"gap": 3.4, "between": "whimper"}),  # he pats the chair from 0.85; the door shot runs 3.1 to 6.65
        ("rival-black-fate", "Léo and Luana’s fates.", [], 0, 6, {"black": True, "fates": ["LÉO · He kept both crews. He lost his friends.", "LUANA · She stayed with whoever held the chair."]}),
    ]),
}
EFFECTS = {  # name -> (seconds, sound-effects prompt, dB against the lines)
    "shot": (1.6, "one single pistol gunshot fired outdoors at night on a concrete terrace, close, dry, a short slap of echo off walls, no music, no voices", -2),
    "laughter": (5.5, "a dozen friends at a long outdoor dinner table burst out laughing and cheering after a toast, glasses clinking, warm, no music", -9),
}
WHIMPER = (131.15, 133.05)  # Farofa's refusal in the shipped kill mix


def run(*args):
    return subprocess.run(args, check=True, capture_output=True)


def pcm(path, start=None, end=None):
    cut = [] if start is None else ["-ss", f"{start:.3f}", "-t", f"{end - start:.3f}"]
    return array("h", run("ffmpeg", "-v", "error", *cut, "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-").stdout)


def trimmed(samples, floor=260, pad=.04):
    """Without the silence at both ends, so a line starts on the frame it is given."""
    hot = [i for i in range(0, len(samples), 48) if abs(samples[i]) > floor]
    if not hot:
        return samples
    return samples[max(0, hot[0] - int(pad * RATE)):min(len(samples), hot[-1] + int(.12 * RATE))]


def level(samples):
    """dB of the loud half of a take: the level a listener hears, not its pauses."""
    frame = RATE // 20
    rms = sorted(math.sqrt(sum(s * s for s in samples[i:i + frame]) / frame) for i in range(0, len(samples) - frame, frame))
    top = rms[len(rms) // 2:] or [1]
    return 20 * math.log10(max(1, sum(top) / len(top)) / 32768)


def gained(samples, db):
    k = 10 ** (db / 20)
    k = min(k, 28000 / max(1, max(abs(s) for s in samples)))
    return array("h", (int(s * k) for s in samples))


def mouth(samples):
    """Jaw opening at 25 Hz, as tools/voice/cell-mouth.py bakes it."""
    frame = RATE // 25
    rms = [math.sqrt(sum(s * s for s in samples[i:i + frame][::6]) / max(1, len(samples[i:i + frame][::6]))) / 32768 for i in range(0, len(samples), frame)]
    floor = .009
    loud = max(floor + .001, sorted(rms)[int(.94 * len(rms))])
    return "".join(format(round(15 * min(1, max(0, (v - floor) / (loud - floor))) ** .8), "x") for v in rms)


def voices():
    cast = json.loads((CAST / "story.json").read_text())["cast"]
    narrator = json.loads((CAST / "narrator.json").read_text())
    out = {who: ("ElevenLabs", cast[who.upper()]["voice_id"], {"model_id": story.SPEECH}) for who in ("Léo", "Luana", "Tomé")}
    out["Nando"] = ("ElevenLabs", json.loads((CAST / "campaign-audition/selected.json").read_text())["Nando"]["voice_id"], {"model_id": story.SPEECH})
    out[N] = ("ElevenLabs", narrator["voice_id"], {"model_id": narrator["model_id"], "voice_settings": narrator["voice_settings"]})
    out["Seu Aurélio"] = ("Pioneer", json.loads((CAST / "gilvan/A/candidate.json").read_text())["voice_id"], {})
    return out


def take(who, text, direction, cast, record, plan):
    """A new line's samples, recorded once. A take that loses the words is tried again on another seed, then undirected."""
    provider, voice, extra = cast[who]
    for attempt, (tags, seed) in enumerate(((direction, 71), (direction, 72), ("", 71))):
        if provider == "Pioneer":
            ask = {"text": text, "voice_id": voice, **({"seed": seed} if attempt else {})}
        else:
            spoken = f"[{tags}] {text}" if tags and extra["model_id"] == story.SPEECH else text
            ask = {"text": spoken, "seed": seed, "language_code": "en", **extra}
        stamp = hashlib.sha256(json.dumps([voice, ask], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
        master = WORK / f"{stamp}.{'wav' if provider == 'Pioneer' else 'mp3'}"
        if record.get(stamp, {}).get("kept"):
            return pcm(master)
        if stamp in record:
            continue
        if plan:
            print("  to record:", who, "·", text)
            return array("h", [0] * RATE * 3)
        if not master.exists():
            if provider == "Pioneer":
                import audition
                master.write_bytes(audition.post("/api/v1/tts", ask))
            else:
                master.write_bytes(story.post(f"/text-to-speech/{voice}?output_format=mp3_44100_192", ask, raw=True))
        said = heard(master, "en")
        want, got = plain(text).split(), plain(said).split()
        kept = sum(w in got for w in want) >= len(want) - 1 and len(got) <= len(want) + 2
        record[stamp] = {"speaker": who, "script": text, "direction": tags, "provider": provider, "voice_id": voice, "request": ask, "master": master.name,
                         "sha256": hashlib.sha256(master.read_bytes()).hexdigest(), "transcript": said, "kept": kept, "date": datetime.date.today().isoformat(),
                         "permission": "Project-selected synthetic cast; owner authorized generating what the rival endings need on 2026-12-05."}
        save(record)
        print(" ok " if kept else " no ", who, "·", said)
        if kept:
            return pcm(master)
    sys.exit(f"No take kept the words: {who}: {text}")


def effect(name, record, plan):
    seconds, prompt, _ = EFFECTS[name]
    ask = {"text": prompt, "duration_seconds": seconds, "prompt_influence": .6}
    stamp = hashlib.sha256(json.dumps(ask, sort_keys=True).encode()).hexdigest()[:16]
    master = WORK / f"{name}-{stamp}.mp3"
    if not master.exists():
        if plan:
            print("  to generate:", name)
            return array("h", [0] * int(seconds * RATE))
        master.write_bytes(story.post("/sound-generation", ask, raw=True))
        record[stamp] = {"effect": name, "tool": "ElevenLabs sound-generation API", "request": ask, "master": master.name,
                         "sha256": hashlib.sha256(master.read_bytes()).hexdigest(), "date": datetime.date.today().isoformat()}
        save(record)
    return pcm(master)


def save(record):
    (WORK / "record.json").write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main(plan):
    (WORK / "prior").mkdir(parents=True, exist_ok=True)
    timeline_path, prior_path = GAME / "timeline.json", WORK / "prior/timeline.json"
    timeline = json.loads(timeline_path.read_text())
    if not plan and any("-narrated-" in c["audio"] for c in timeline["cuts"]):
        raise SystemExit("This first pass would overwrite the narrated films. Use make rival-table.")
    if not prior_path.exists():  # the shipped cuts are the source of every line that stays
        shutil.copyfile(timeline_path, prior_path)
        for cut in timeline["cuts"]:
            if cut["id"] in CUTS:
                shutil.copyfile(GAME / cut["audio"], WORK / "prior" / Path(cut["audio"]).name)
    prior = {c["id"]: c for c in json.loads(prior_path.read_text())["cuts"] if c["id"] in CUTS}
    lifted = {(l["who"], l["text"]): (WORK / "prior" / Path(c["audio"]).name, l["start"], l["end"]) for c in prior.values() for l in c["lines"]}
    record_path = WORK / "record.json"
    record = json.loads(record_path.read_text()) if record_path.exists() else {}
    cast = voices()
    kill_mix = WORK / "prior" / Path(prior["rival-kill"]["audio"]).name
    reference = sorted(level(trimmed(pcm(path, a - .05, b + .15))) for path, a, b in lifted.values())
    target = reference[len(reference) // 2]
    built = []
    for ident, (title, music, scenes) in CUTS.items():
        track, lines, timed = array("h"), [], []

        def lay(samples, at):
            start = int(at * RATE)
            if len(track) < start + len(samples):
                track.extend([0] * (start + len(samples) - len(track)))
            for i, s in enumerate(samples):
                track[start + i] = max(-32768, min(32767, track[start + i] + s))

        clock = 0.0
        for key, action, script, lead, tail, more in scenes:
            start, clock = clock, clock + lead
            for n, (who, text, direction) in enumerate(script):
                if direction is None:
                    path, a, b = lifted[(who, text)]
                    samples = trimmed(pcm(path, a - .05, b + .15))
                else:
                    samples = trimmed(take(who, text, direction, cast, record, plan))
                    samples = gained(samples, target - level(samples))
                if n:
                    if more.get("between") == "whimper":
                        lay(pcm(kill_mix, *WHIMPER), clock + .2)
                    clock += more.get("gap", .55)
                lay(samples, clock)
                end = clock + len(samples) / RATE
                lines.append({"who": who, "text": text, "start": round(clock, 4), "end": round(end, 4), "mouth": mouth(samples)})
                clock = end
            if "after" in more:
                name, wait = more["after"]
                lay(gained(effect(name, record, plan), EFFECTS[name][2]), clock + wait)
            for name, at in more.get("sounds", []):
                shot = effect(name, record, plan)
                lay(gained(shot, target + EFFECTS[name][2] - level(shot)), start + at)
            clock += tail
            scene = {"id": key, "start": round(start, 4), "action": action}
            if "clip" in more:
                scene["clip"] = {"src": more["clip"], "at": 0, "length": 10}
            if "card" in more:  # a time card holds for its whole black
                scene["cards"] = [{"at": 0, "text": more["card"], "length": round(clock - start, 4)}]
            if "fates" in more:  # the two fates follow whatever the Narrator says here
                first = round(clock - start - 6, 4)
                scene["cards"] = [{"at": first, "text": more["fates"][0]}, {"at": first + 3, "text": more["fates"][1]}]
            if more.get("black"):
                scene["black"] = True
            scene["end"] = round(clock, 4)
            timed.append(scene)
        track.extend([0] * max(0, int(clock * RATE) - len(track)))
        raw = track[:int(clock * RATE)].tobytes()
        name = f"{ident}-{hashlib.sha256(raw).hexdigest()[:16]}.ogg"
        print(f"{ident}: {clock:.1f} s, {len(lines)} lines, {len(timed)} scenes -> audio/{name}")
        if plan:
            continue
        for old in (GAME / "audio").glob(ident + "-*.ogg"):
            old.unlink()
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-c:a", "libopus", "-b:a", "56k", str(GAME / "audio" / name)], input=raw, check=True)
        built.append({"id": ident, "title": title, "duration": round(clock, 4), "audio": "audio/" + name, "lines": lines, "scenes": timed, "music": music})
    if plan:
        return
    done = {c["id"]: c for c in built}
    timeline["cuts"] = [done.get(c["id"], c) for c in timeline["cuts"]]
    timeline_path.write_text(json.dumps(timeline, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Wrote", ", ".join(done), "to", timeline_path.relative_to(ROOT))


if __name__ == "__main__":
    main("--plan" in sys.argv)
