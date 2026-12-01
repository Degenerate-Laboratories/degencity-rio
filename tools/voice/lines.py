"""Record the game's spoken lines in each speaker's locked cast voice, and bundle them for the client.

    python3 tools/voice/lines.py artifacts/private-authoring/voices/lines.json

The sheet maps each speaker to a rendered audition candidate ("nando": "nando/A") and lists the lines, each with the
caption exactly as the game shows it ("NANDO: Ô, tu é novo..."). The text after the first ": " is spoken. Every take
goes through the audition tool's gates: pitch near the anchor's, drift from the anchor, and transcription back to the
script. Masters stay beside the sheet (takes/, review page); the game gets mono Opus in public/sound/lines/ and a
manifest from caption to [file, seconds].
"""

import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import audition as a  # noqa: E402

RECIPE = 1  # raise to re-render every line after changing how lines are made
PUBLIC = Path(__file__).resolve().parents[2] / "public/sound/lines"


def spoken_text(line):
    return line.get("text") or line["caption"].split(": ", 1)[1]


def render(sheet_path):
    sheet = json.loads(sheet_path.read_text(encoding="utf-8"))
    voices = sheet_path.parent
    spec = json.loads((voices / "spec.json").read_text(encoding="utf-8"))
    a.LEXICON.update(spec.get("lexicon", {}))
    slang = a.slang_words(spec)
    lock = a._lock(voices)  # held until this process exits
    takes = voices / "takes"
    takes.mkdir(exist_ok=True)
    record_path = takes / "lines.json"
    old = {r["id"]: r for r in a._read(record_path).get("lines", [])}
    cast = {who: a._read(voices / pick / "candidate.json") for who, pick in sheet["cast"].items()}
    anchors = {who: a.measure(voices / pick / "anchor.wav") for who, pick in sheet["cast"].items()}
    done = []

    def save():
        a._write(record_path, {"cast": sheet["cast"], "lines": done})

    for line in sheet["lines"]:
        who, text = line["who"], spoken_text(line)
        voice, anchor = cast[who]["voice_id"], anchors[who]
        stamp = a._digest(voice, a.spoken(text), RECIPE)
        clip_path = takes / f"{line['id']}.wav"

        def ok(t, anchor=anchor):
            return a._in_voice(t, anchor) and t["heard"] >= a.MIN_MATCH

        before = old.get(line["id"], {})
        if before.get("stamp") == stamp and clip_path.exists():
            clip = a.measure(clip_path)
            again = {**before, **clip, "drift": a.drift(clip, anchor), "heard": a.heard(before["spoken"], before.get("said", ""), slang)}
            again["passed"] = ok(again)
            if again["passed"]:
                done.append(a._tidy(again))
                save()
                continue
        calm = re.sub(r"!+", ".", text)
        rungs = [("as written", text)] + ([("exclamation marks dropped", calm)] if calm != text else [])

        def tries(line=line, voice=voice, anchor=anchor, rungs=rungs):
            for rung, (label, said_text) in enumerate(rungs):
                for n in range(a.ATTEMPTS):
                    path = a._speak(takes / f"{line['id']}-{rung}{n}.wav", said_text, voice)
                    said = a.transcribe(path)
                    clip = a.measure(path)
                    yield {"path": path, "take": label, "spoken": said_text, "said": said, "heard": a.heard(said_text, said, slang),
                           "drift": a.drift(clip, anchor), **clip}

        take = a._best(tries(), ok, lambda t, anchor=anchor: t["heard"] - abs(t["pitch"] / max(anchor["pitch"], 1) - 1) - t["drift"] / 20)
        take["path"] = take["path"].replace(clip_path)
        done.append(a._tidy({**line, "voice": sheet["cast"][who], "voice_id": voice, "stamp": stamp, **take}))
        print(f"{line['id']}  {who}  {'ok' if take['passed'] else 'check'}  heard {take['heard']} drift {take['drift']} "
              f"{take['pitch']:.0f}/{anchor['pitch']:.0f} Hz", flush=True)
        save()
    save()
    bundle(sheet, done, takes)
    page(sheet_path.parent, done)


def bundle(sheet, done, takes):
    """Mono Opus at speech bitrate, levelled to one loudness so speakers sit together. Masters stay untouched."""
    PUBLIC.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for line in done:
        out = PUBLIC / f"{line['id']}.ogg"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(takes / line["path"]), "-af", "loudnorm=I=-18:TP=-2:LRA=11",
                        "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "40k", "-application", "voip", str(out)], check=True)
        manifest[line["caption"]] = [out.name, line["seconds"]]
    wanted = {name for name, _ in manifest.values()} | {"manifest.json"}
    for stale in PUBLIC.iterdir():
        if stale.name not in wanted:
            stale.unlink()
    (PUBLIC / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(len(manifest), "lines bundled in", PUBLIC)


def page(voices, done):
    e = a.html.escape
    rows = "".join(
        f"<tr><td><b>{e(line['who'])}</b><br><span class=muted>{e(line['voice'])}</span></td>"
        f"<td>{e(line['caption'])}<br><span class=muted>{e(line.get('en', ''))}</span>"
        f"<audio controls preload=none src=\"takes/{e(line['path'])}\"></audio>"
        f"<span class=tag>{line['seconds']} s · {line['pitch']:.0f} Hz · drift {line['drift']} · heard {line['heard']}"
        f"{' · ' + e(line['take']) if line['take'] != 'as written' else ''}</span>"
        + ("" if line["passed"] else f"<div class=warn>Check this one. Heard as: “{e(line.get('said', ''))}”</div>")
        + f"</td><td><label><input type=radio data-pick name=\"{e(line['id'])}\" value=keep> keep</label><br>"
          f"<label><input type=radio data-pick name=\"{e(line['id'])}\" value=retake> retake</label></td></tr>"
        for line in done)
    script = """
const key='degencity-rio:line-picks';const saved=JSON.parse(localStorage.getItem(key)||'{}');
for(const el of document.querySelectorAll('[data-pick]')){el.checked=saved[el.name]===el.value;el.addEventListener('input',()=>{saved[el.name]=el.value;localStorage.setItem(key,JSON.stringify(saved))})}
document.querySelector('#copy').addEventListener('click',async()=>{const out=Object.entries(saved).map(([k,v])=>k+': '+v);await navigator.clipboard.writeText(out.join('\\n'));document.querySelector('#count').textContent='Copied'});
document.addEventListener('play',e=>{for(const x of document.querySelectorAll('audio'))if(x!==e.target)x.pause()},true);
"""
    document = (f"<!doctype html><meta charset=utf-8><title>DegenCity Rio · Quest lines</title><style>{a.PAGE_STYLE}</style>"
                "<h1>Quest lines</h1><p class=muted>Every spoken job, phone and Duda line, in the speaker's locked voice. These masters are what the game "
                "plays (as Opus, levelled). Mark each keep or retake, then copy your marks.</p>"
                f"<table><tr><th>Speaker</th><th>Line</th><th>Verdict</th></tr>{rows}</table>"
                f"<div class=bar><button id=copy type=button>Copy marks</button><span id=count></span></div><script>{script}</script>")
    (voices / "lines.html").write_text(document, encoding="utf-8")
    print(voices / "lines.html")


if __name__ == "__main__":
    render(Path(sys.argv[1]))
