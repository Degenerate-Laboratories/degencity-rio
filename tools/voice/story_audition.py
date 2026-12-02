"""Voice options for the story's cast, to choose from by ear.

    python3 tools/voice/story_audition.py artifacts/private-authoring/voices/story-audition/options.json

The sheet lists, per character, the text to speak and several voice descriptions. Each description is designed on
ElevenLabs (three takes each) and the takes are saved beside the sheet with a page, index.html, to listen on. A take
already on disk is not made again. picks.json keeps each take's generated voice id, description and seed, so the chosen
one can be minted for tools/voice/story.py.
"""

import base64
import html
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import story  # noqa: E402


def main(sheet_path):
    sheet, folder = json.loads(sheet_path.read_text(encoding="utf-8")), sheet_path.parent
    picks_path = folder / "picks.json"
    picks = json.loads(picks_path.read_text(encoding="utf-8")) if picks_path.exists() else {}
    selected_path = folder / "selected.json"
    selected = {entry["card"] for entry in json.loads(selected_path.read_text(encoding="utf-8")).values()} if selected_path.exists() else set()
    page = ["<!doctype html><meta charset=utf-8><title>Rio voices</title><style>body{font:16px system-ui;max-width:900px;margin:2em auto;padding:0 1em;background:#14161a;color:#e8e6df}"
            "h2{margin-top:2em;border-top:1px solid #444;padding-top:1em}section{margin:1em 0;padding:.8em 1em;background:#1f2228;border-radius:8px}"
            "b{color:#f2c230}p{margin:.3em 0;color:#aab}audio{height:32px;vertical-align:middle;margin:.2em .6em .2em 0}.t{font-style:italic;color:#8a94a3}</style><h1>Rio · voice options</h1>"
            "<p>Play each reading and use the code beside it to identify your choice.</p>"]
    for who, part in sheet.items():
        page.append(f"<h2>{html.escape(part.get('name', who))}</h2>")
        for key, option in part["options"].items():
            text = option.get("text", part["text"])
            page.append(f"<section><b>{who}-{key}</b> · {html.escape(option['idea'])}<p>{html.escape(option['description'])}</p><p class=t>{html.escape(text)}</p>")
            names = [f"{who}-{key}{n}" for n in (1, 2, 3)]
            if not all((folder / f"{name}.mp3").exists() for name in names):
                made = story.post("/text-to-voice/design", {"voice_description": option["description"], "model_id": story.DESIGN, "text": text, "seed": option["seed"]})
                for name, take in zip(names, made["previews"]):
                    (folder / f"{name}.mp3").write_bytes(base64.b64decode(take["audio_base_64"]))
                    picks[name] = {"generated_voice_id": take["generated_voice_id"], "description": option["description"], "seed": option["seed"], "text": text}
                picks_path.write_text(json.dumps(picks, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
                print("designed", who, key)
            for name in names:
                if (folder / f"{name}.mp3").exists():
                    label = html.escape(name) + (" · current game voice" if name in selected else "")
                    page.append(f"<div><audio controls preload=none aria-label='{label}' src='{name}.mp3'></audio>{label}</div>")
            page.append("</section>")
    (folder / "index.html").write_text("\n".join(page), encoding="utf-8")
    print(folder / "index.html")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
