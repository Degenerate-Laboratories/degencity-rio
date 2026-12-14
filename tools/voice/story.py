"""Story voices: design each speaker's voice on ElevenLabs once, speak every screenplay line with it, bundle the clips.

    make story-voices
    python3 tools/voice/story.py --line 0.02.14 --line 0.02.15

The private cast sheet (artifacts/private-authoring/voices/story.json) holds the acts to voice and each speaker's voice
description and seed and, once the voice is made, its id. Masters and the record of every request stay beside it in story-takes/. The game
gets mono Opus in public/sound/story/ and a manifest from line id to [file, seconds] (src/client/dialogue-voice.ts).
A line is spoken again only when its text, voice, model or seed changes.

The key is ELEVENLABS_API_KEY or ELEVEN_LABS_API_KEY, from the environment or the repo's Git-ignored .env. It is sent
as a header and never printed.
"""

import argparse
import base64
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VOICES = ROOT / "artifacts/private-authoring/voices"
SHEET, TAKES, PUBLIC = VOICES / "story.json", VOICES / "story-takes", ROOT / "public/sound/story"
API, DESIGN, SPEECH = "https://api.elevenlabs.io/v1", "eleven_ttv_v3", "eleven_v4"
# How a line that is not spoken in the room is heard: down the phone, or through a door.
HEARD = {"PHONE": "highpass=f=380,lowpass=f=3200,acompressor=threshold=-22dB:ratio=5,", "O.S.": "lowpass=f=1700,"}


def key():
    for name in ("ELEVENLABS_API_KEY", "ELEVEN_LABS_API_KEY"):
        if os.environ.get(name):
            return os.environ[name]
        found = re.search(rf"^{name}\s*=\s*[\"']?([^\"'\s#]+)", (ROOT / ".env").read_text(), re.M) if (ROOT / ".env").exists() else None
        if found:
            return found.group(1)
    sys.exit("No ElevenLabs key: set ELEVENLABS_API_KEY or put ELEVEN_LABS_API_KEY in .env")


def post(path, body, raw=False):
    request = urllib.request.Request(API + path, json.dumps(body).encode(), {"xi-api-key": key(), "content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=180) as reply:
            return reply.read() if raw else json.load(reply)
    except urllib.error.HTTPError as error:
        sys.exit(f"{path}: HTTP {error.code} {error.read()[:400].decode(errors='replace')}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--line", action="append", help="Record only this line with its existing voice and keep the other bundled takes.")
    selected = set(parser.parse_args().line or [])
    sheet = json.loads(SHEET.read_text(encoding="utf-8"))
    TAKES.mkdir(exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    acts = {line.split(".")[0] for line in selected}
    lines = [row for act in sheet["acts"] if not selected or str(act) in acts
             for scene in json.loads((ROOT / f"src/story/acts/act-{act}.json").read_text(encoding="utf-8"))["scenes"]
             for row in scene["rows"] if row.get("kind") == "line" and row["text"].strip() and (not selected or row["id"] in selected)]
    prefixes = tuple(os.environ.get("STORY_LINE_PREFIXES", "").split())
    if prefixes:
        lines = [row for row in lines if row["id"].startswith(prefixes)]
    if selected:
        missing = selected - {row["id"] for row in lines if sheet["cast"].get(row["speaker"], {}).get("voice_id")}
        if missing:
            sys.exit("No line or assigned voice for " + ", ".join(sorted(missing)))
    for who, voice in sheet["cast"].items():
        # A speaker whose voice is still being chosen (story_audition.py) stays silent.
        if selected or prefixes or voice.get("voice_id") or voice.get("pending"):
            continue
        # The voice is designed speaking its own lines.
        text = " ".join(row["text"] for row in lines if row["speaker"] == who)
        while len(text) < 100:
            text += " " + text
        made = post("/text-to-voice/design", {"voice_description": voice["description"], "model_id": DESIGN, "text": text[:1000], "seed": voice["seed"]})
        pick = made["previews"][0]
        (TAKES / f"design-{voice['name']}.mp3").write_bytes(base64.b64decode(pick["audio_base_64"]))
        voice["voice_id"] = post("/text-to-voice", {"voice_name": voice["name"], "voice_description": voice["description"], "generated_voice_id": pick["generated_voice_id"]})["voice_id"]
        voice["designed"] = datetime.date.today().isoformat()
        SHEET.write_text(json.dumps(sheet, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("voice", who, voice["name"])
    record_path = TAKES / "record.json"
    record = json.loads(record_path.read_text(encoding="utf-8")) if record_path.exists() else {}
    index = PUBLIC / "manifest.json"
    manifest = json.loads(index.read_text(encoding="utf-8")) if (selected or prefixes) and index.exists() else {}
    spent = 0
    for row in lines:
        voice = sheet["cast"].get(row["speaker"])
        if not voice and row["speaker"] == "NANDO":
            # Nando was cast in the campaign before the screenplay gained his breakfast lines.
            nando = json.loads((VOICES / "campaign-audition/selected.json").read_text())["Nando"]
            voice = {"name": "Nando", "voice_id": nando["voice_id"]}
        if not voice or voice.get("pending") or not voice.get("voice_id"):
            print("no voice for", row["speaker"], row["id"])
            continue
        # A Pioneer voice (alpha.pioneers.dev, minted from a picked audition take) speaks through /api/v1/tts.
        pioneer = voice.get("tool") == "pioneer"
        ask = {"text": row["text"], "voice_id": voice["voice_id"]} if pioneer else {"text": row["text"], "model_id": SPEECH, "seed": sheet.get("seed", 1), "language_code": "en"}
        stamp = hashlib.sha256(json.dumps([voice["voice_id"], ask], sort_keys=True).encode()).hexdigest()[:16]
        master, out = TAKES / f"{row['id']}-{stamp}.{'wav' if pioneer else 'mp3'}", PUBLIC / f"{row['id']}.ogg"
        previous = record.get(row["id"], {})
        render = not master.exists()
        if render:
            pending = master.with_suffix(".pending")
            pending.write_bytes(__import__("audition").post("/api/v1/tts", ask) if pioneer else post(f"/text-to-speech/{voice['voice_id']}?output_format=mp3_44100_192", ask, raw=True))
            pending.replace(master)
            spent += len(row["text"])
        changed = render or previous.get("master") != master.name
        if changed or not out.exists():
            pending = out.with_suffix(".pending.ogg")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(master), "-af", HEARD.get(row.get("channel"), "") + "loudnorm=I=-18:TP=-2:LRA=11",
                            "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "40k", "-application", "voip", str(pending)], check=True)
            pending.replace(out)
        if changed:
            record[row["id"]] = {"speaker": row["speaker"], "text": row["text"], "voice": voice["name"], "voice_id": voice["voice_id"], "model": "alpha.pioneers.dev /api/v1/tts" if pioneer else SPEECH,
                                 "seed": ask.get("seed"), "master": master.name, "sha256": hashlib.sha256(master.read_bytes()).hexdigest(), "date": datetime.date.today().isoformat()}
            record_path.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        seconds = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)], check=True, capture_output=True, text=True).stdout)
        manifest[row["id"]] = [out.name, round(seconds, 2), row["speaker"], row["text"]]
    if not (selected or prefixes):
        for stale in PUBLIC.glob("*.ogg"):
            if stale.stem not in manifest:
                stale.unlink()
    index.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(manifest)} lines bundled, {spent} characters spoken this run, {sum(v[1] for v in manifest.values()):.0f} s")


if __name__ == "__main__":
    main()
