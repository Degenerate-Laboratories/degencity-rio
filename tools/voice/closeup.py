"""A line's close-up, from a clip in which the video model speaks the line itself (docs/STORY.md, Films).
Usage: closeup.py <line id> <clip.mp4> [start seconds] [end seconds]

The clip's own speech is converted to the speaker's picked voice (ElevenLabs speech-to-speech), so the mouth and the
voice stay in step. Writes the take beside the story takes as <id>-closeup.mp3 (story.py bundles it in place of the
spoken take), the silent clip to public/film/lines/<id>.mp4 and the list the game reads, public/film/lines/manifest.json.
Prints what the clip's speech was heard as, to check against the line. Then run `make story-voices`.
"""
import json
import subprocess
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import story

FILMS = story.ROOT / "public/film/lines"


def upload(path, fields, file):
    """A multipart POST: text fields and one audio file."""
    edge = uuid.uuid4().hex
    body = b"".join(f'--{edge}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
    body += f'--{edge}\r\nContent-Disposition: form-data; name="{file[0]}"; filename="take.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n'.encode() + file[1] + f"\r\n--{edge}--\r\n".encode()
    request = urllib.request.Request(story.API + path, body, {"xi-api-key": story.key(), "content-type": f"multipart/form-data; boundary={edge}"})
    try:
        with urllib.request.urlopen(request, timeout=180) as reply:
            return reply.read()
    except urllib.error.HTTPError as error:
        sys.exit(f"{path}: HTTP {error.code} {error.read()[:400].decode(errors='replace')}")


def main():
    line, clip = sys.argv[1], Path(sys.argv[2])
    cut = (["-ss", sys.argv[3]] if len(sys.argv) > 3 else []) + (["-to", sys.argv[4]] if len(sys.argv) > 4 else [])
    row = next((r for act in sorted((story.ROOT / "src/story/acts").glob("act-*.json")) for scene in json.loads(act.read_text())["scenes"]
                for r in scene["rows"] if r.get("id") == line), None) or sys.exit(f"No line {line}")
    voice = json.loads((story.VOICES / "story.json").read_text())["cast"][row["speaker"]]
    said = subprocess.run(["ffmpeg", "-v", "error", "-i", str(clip), *cut, "-vn", "-f", "mp3", "-b:a", "192k", "-"], check=True, capture_output=True).stdout
    heard = json.loads(upload("/speech-to-text", {"model_id": "scribe_v1", "language_code": "en"}, ("file", said)))["text"].strip()
    print(f"line:  {row['text']}\nheard: {heard}")
    take = story.VOICES / "story-takes" / f"{line}-closeup.mp3"
    take.write_bytes(upload(f"/speech-to-speech/{voice['voice_id']}?output_format=mp3_44100_192",
                            {"model_id": "eleven_multilingual_sts_v2", "remove_background_noise": "true"}, ("audio", said)))
    (story.ROOT / "public/sound/story" / f"{line}.ogg").unlink(missing_ok=True)
    FILMS.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(clip), *cut, "-an", "-vf", "scale=960:-2", "-c:v", "libx264", "-crf", "27", "-preset", "slow",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(FILMS / f"{line}.mp4")], check=True)
    (FILMS / "manifest.json").write_text(json.dumps(sorted(p.stem for p in FILMS.glob("*.mp4"))) + "\n")
    print(f"{take.name} in {voice['name']}; {FILMS / (line + '.mp4')}")


if __name__ == "__main__":
    main()
