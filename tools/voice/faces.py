"""Solve the face for every story line that is spoken on screen (docs/OFFLINE-VOICE.md, Audio2Face-3D Claire).
Usage: FACE_GENERATE_URL=http://host:8017/generate python3 tools/voice/faces.py

Each line's master (the take story.py bundles) becomes a mono 48 kHz WAV and its solved curves, <line id>.wav and
<line id>.json in artifacts/private-authoring/voices/story-faces/. Lines down the phone or from off screen have no face.
A line is solved again only when its master changes.
"""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dialogue"))
import bake_face
import story

FACES = story.VOICES / "story-faces"


def main():
    endpoint = os.environ.get("FACE_GENERATE_URL") or sys.exit("Set FACE_GENERATE_URL to the Claire face/generate endpoint")
    sheet, record = json.loads(story.SHEET.read_text(encoding="utf-8")), json.loads((story.TAKES / "record.json").read_text(encoding="utf-8"))
    FACES.mkdir(exist_ok=True)
    solved = frames = 0
    for act in sheet["acts"]:
        for scene in json.loads((story.ROOT / f"src/story/acts/act-{act}.json").read_text(encoding="utf-8"))["scenes"]:
            for row in scene["rows"]:
                if row.get("kind") != "line" or row.get("channel") in story.HEARD or row["id"] not in record:
                    continue
                master = story.TAKES / record[row["id"]]["master"]
                wav, face, stamp = FACES / f"{row['id']}.wav", FACES / f"{row['id']}.json", hashlib.sha256(master.read_bytes()).hexdigest()
                if not (face.exists() and json.loads(face.read_text()).get("master") == stamp):
                    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(master), "-af", "loudnorm=I=-18:TP=-2:LRA=11", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", str(wav)], check=True)
                    result = bake_face.bake(wav, face, endpoint)
                    face.write_text(json.dumps({**result, "master": stamp, "speaker": row["speaker"]}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
                    solved += 1
                frames += json.loads(face.read_text())["frame_count"]
    print(f"{solved} lines solved this run, {len(list(FACES.glob('*.json')))} faces, {frames} frames")


if __name__ == "__main__":
    main()
