"""Build the five ending reads from exact cast performances, with a clean dialogue stem for picture editing."""
import argparse
from functools import cache
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

import numpy as np


ROOT = Path(__file__).resolve().parents[2]
BOARD = ROOT / "review/endings"
VOICE_WORK = ROOT / "artifacts/private-authoring/voices"
SOUND_LIBRARY = ROOT / "sound-library/elevenlabs-2026-11-27"
RATE = 48000
RIVAL_CUTS = {"rival-kill": ("Shove Luana and fire", "Tomé dies"),
              "rival-spare": ("Don’t kill", "Tomé lives")}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def samples(seconds):
    return round(RATE * seconds)


def seconds(frames):
    return round(frames / RATE, 4)


@cache
def decode(path, filters):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-nostdin", "-i", str(path),
        "-vn", "-af", filters, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"])
    return np.frombuffer(raw, dtype="<f4")


def voice_samples(cue):
    filename = Path(cue["take"]["src"]).stem
    if filename.startswith("review-"):
        receipt = VOICE_WORK / "ending-review/masters" / filename.removeprefix("review-") / "record.json"
    else:
        receipt = VOICE_WORK / "campaign-takes" / (filename + ".json")
    record = read(receipt)
    master = receipt.parent / record["master"]
    spoken = record.get("script", record["request"]["text"])
    if spoken != cue["text"] or record["speaker"] != cue["who"] or sha(master.read_bytes()) != record["sha256"]:
        raise ValueError(f"Wrong master for {cue['id']}")
    # The receipt may use SSML or an actor's performance tag. The matched exact take
    # in voice-takes.json supplies the caption. Preserve the dry performance in full.
    pcm = decode(master, "loudnorm=I=-18:TP=-2.5:LRA=11")
    audible = np.flatnonzero(abs(pcm) > 0.002)
    if not len(audible):
        raise ValueError(f"Silent performance for {cue['id']}")
    start = max(0, audible[0] - samples(.09))
    end = min(len(pcm), audible[-1] + samples(.16))
    return pcm[start:end]


def encode(pcm, output, codec):
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-f", "f32le", "-ar", str(RATE),
        "-ac", "1", "-i", "pipe:0", *codec, str(output)], input=pcm.astype("<f4").tobytes(), check=True)


def mix_at(target, source, offset, length, peak, loop=False):
    size = min(length, len(target) - offset)
    if size <= 0 or not len(source):
        return
    if loop:
        source = np.tile(source, (size + len(source) - 1) // len(source))
    part = source[:size].copy()
    part *= peak / max(0.001, np.max(abs(part)))
    fade = min(samples(.15), len(part) // 2)
    if fade:
        ramp = np.linspace(0, 1, fade, dtype=np.float32)
        part[:fade] *= ramp
        part[-fade:] *= ramp[::-1]
    target[offset:offset + len(part)] += part


@cache
def effect(name):
    if name == "farofa":
        path = ROOT / "public/sound/home/bark-1.ogg"
    else:
        row = next(r for r in read(SOUND_LIBRARY / "manifest.json")["sounds"] if r["id"] == name)
        path = SOUND_LIBRARY / row["file"]
        if sha(path.read_bytes()) != row["sha256"]:
            raise ValueError(f"Sound library receipt mismatch for {name}")
    return decode(path, "anull")


def scene_read(scene, cue_map, allow_pickups=False):
    scene_id = scene["id"]
    lines = []
    clips = []
    # Preserve the response as an actor's turn, with a short conversational gap.
    opening_hold = {"rival-takeover": 4.0, "rival-chair": 1.4}.get(scene_id, .24)
    cursor = samples(opening_hold)
    for line in scene["dialogue"]:
        key = (scene["id"], line["who"], line["text"])
        cue = cue_map.get(key)
        pending = not cue or not cue.get("take")
        if pending:
            if not allow_pickups:
                raise ValueError(f"Missing exact recording: {key}")
            voice = np.zeros(samples(max(2.5, len(line["text"].split()) / 2.5 + .55)), dtype=np.float32)
        else:
            voice = voice_samples(cue)
        clips.append((cursor, voice))
        lines.append({**({"awaitingVoice": True} if pending else {}), "cueId": line["id"], "sceneId": scene["id"], "who": line["who"], "text": line["text"],
                      "start": seconds(cursor), "end": seconds(cursor + len(voice))})
        pause = .24
        if line.get("stage"):
            # The choice is spoken in the previous room. Let the cut land before the next voice.
            pause = 1.65
        if line.get("id") == "rival-inherits-leo":
            # After the first key changes hands, the desk recurs over several weeks.
            pause = 6.0
        if line.get("id") == "rival-takeover-six-months":
            pause = 1.0
        if line.get("id") == "rival-chair-leo":
            pause = 2.55  # Léo has made room for Farofa. On this branch he waits in vain.
        cursor += len(voice) + samples(pause)
    # Hold the action following the final words without turning brief pauses into long empty shots.
    end_hold = 4.0 if scene_id == "rival-chair" else .28
    duration = max(cursor + samples(end_hold), samples(scene["seconds"]))
    if clips:
        duration = min(duration, cursor + samples(max(end_hold, 1.25)))
    dry = np.zeros(duration, dtype=np.float32)
    for offset, voice in clips:
        dry[offset:offset + len(voice)] = voice
    mix = dry.copy()
    if scene_id == "rival-inherits":
        mix_at(mix, effect("pistol-shots"), samples(lines[0]["end"] + .18), samples(.65), .23)
        desk = next(line for line in lines if line["cueId"] == "rival-inherits-leo")
        gap = samples(desk["end"] + .24)
        coast = ROOT / "public/sound/coast"
        mix_at(mix, decode(coast / "birds_dawn.ogg", "anull"), gap, samples(2.1), .055)
        mix_at(mix, decode(coast / "crickets.ogg", "anull"), gap + samples(2.35), samples(2.35), .046)
    if scene_id.endswith("-party") or scene_id == "police-yacht":
        mix_at(mix, effect("baile-crowd"), 0, duration, .055, loop=True)
    if scene_id == "police-crossing":
        mix_at(mix, decode(ROOT / "public/sound/coast/wind.ogg", "anull"), 0, duration, .045, loop=True)
    if scene_id == "deadline-flash":
        mix_at(mix, effect("explosion-distant"), max(0, cursor - samples(.10)), samples(2.8), .25)
    if scene_id == "ransom-pay":
        mix_at(mix, effect("farofa"), max(0, cursor - samples(.15)), samples(.9), .16)
    return dry, mix, lines


def write_media(pcm, cut_id, directory, ext, codec):
    # The same samples identify the same performance. Ogg container serials vary on remux.
    stamp = sha(pcm.tobytes())[:16]
    dest = directory / f"{cut_id}-{stamp}{ext}"
    if dest.is_file():
        return dest.relative_to(BOARD).as_posix()
    with tempfile.NamedTemporaryFile(suffix=ext, dir=directory, delete=False) as tmp:
        output = Path(tmp.name)
    try:
        encode(pcm, output, codec)
        output.replace(dest)
    finally:
        output.unlink(missing_ok=True)
    return dest.relative_to(BOARD).as_posix()


def write_screenplay(cut_id, title, scenes, directory):
    paragraphs = ["Title: DegenCity Rio — " + title + "\nDraft date: December 2, 2026"]
    for scene in scenes:
        paragraphs.append(scene["slugline"])
        action_written = False
        for line in scene["dialogue"]:
            if line.get("stage"):
                paragraphs.append(line["stage"])
            elif not action_written:
                paragraphs.append(scene["action"])
                action_written = True
            direction = "(" + line["direction"] + ")\n" if line.get("direction") else ""
            paragraphs.append(line["who"].upper() + "\n" + direction + line["text"])
        if not action_written:
            paragraphs.append(scene["action"])
        paragraphs.extend([scene["sound"], scene["cut"]])
    data = ("\n\n".join(paragraphs) + "\n").encode("utf-8")
    path = directory / (cut_id + "-" + sha(data)[:16] + ".fountain")
    if not path.exists():
        with tempfile.NamedTemporaryFile(dir=directory, delete=False) as tmp:
            tmp.write(data)
        Path(tmp.name).replace(path)
    return path.relative_to(BOARD).as_posix()


def build(allow_pickups=False):
    catalog = read(BOARD / "scenes.json")
    cue_map = {(c["sceneId"], c["who"], c["text"]): c for c in read(BOARD / "voice-takes.json")}
    all_scenes = {s["id"]: s for route in catalog for s in route["scenes"]}
    required = {(s["id"], l["who"], l["text"]) for s in all_scenes.values() for l in s["dialogue"]}
    missing = [k for k in required if not cue_map.get(k, {}).get("take")]
    if missing and not allow_pickups:
        raise SystemExit("Waiting on exact cast recordings:\n" + "\n".join(" · ".join(k) for k in sorted(missing)))
    source = {sid: scene_read(s, cue_map, allow_pickups) for sid, s in all_scenes.items()}
    out = BOARD / "audio/cuts"
    out.mkdir(parents=True, exist_ok=True)
    cuts = []
    for route in catalog:
        variants = RIVAL_CUTS if route["id"] == "rival" else {route["id"]: (route["route"], None)}
        for cut_id, (title, branch) in variants.items():
            scene_ids = [s["id"] for s in route["scenes"] if s.get("branch") in (None, branch)]
            cursor = 0
            scenes, lines, dry, mix = [], [], [], []
            for sid in scene_ids:
                scene_dry, scene_mix, cues = source[sid]
                start = seconds(cursor)
                cursor += len(scene_dry)
                dry.append(scene_dry)
                mix.append(scene_mix)
                scenes.append({"id": sid, "start": start, "end": seconds(cursor)})
                lines.extend({**cue, "start": round(start + cue["start"], 4),
                              "end": round(start + cue["end"], 4)} for cue in cues)
            clean = np.concatenate(dry)
            review = np.concatenate(mix)
            # Keep the same actor levels in both exports, with headroom on louder effects.
            scale = min(1.0, .85 / max(.01, np.max(abs(review)), np.max(abs(clean))))
            cut = {"id": cut_id, "route": route["id"], "title": title, "sceneIds": scene_ids,
                   "duration": seconds(cursor), "scenes": scenes, "lines": lines}
            cut["wavSrc"] = write_media(clean * scale, cut_id, out, ".wav", ["-c:a", "pcm_s24le"])
            cut["src"] = write_media(review * scale, cut_id, out, ".ogg", ["-c:a", "libopus", "-b:a", "112k"])
            cut["scriptSrc"] = write_screenplay(cut_id, title, [all_scenes[sid] for sid in scene_ids], out)
            cuts.append(cut)
            print(f"{cut_id}: {len(lines)} performances, {cut['duration']:.2f} s")
    destination = BOARD / "ending-audio.json"
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=BOARD, delete=False) as tmp:
        json.dump({"cuts": cuts}, tmp, indent=2, ensure_ascii=False)
        tmp.write("\n")
    Path(tmp.name).replace(destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--picture-preview", action="store_true", help="Time pending cast pickups as captioned pauses for picture review")
    build(parser.parse_args().picture_preview)
