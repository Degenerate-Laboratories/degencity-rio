"""Mix the gang-only cuts from recorded story dialogue and the approved rival gunshot."""
import hashlib
import importlib
import json
from array import array
import subprocess

rival = importlib.import_module("rival-table")
ROOT, GAME, RATE = rival.ROOT, rival.GAME, rival.RATE
STORY = ROOT / "public/sound/story"
CUTS = {
    "rival-spare": ("Dia cinco", [
        ("rival-black-hill", "ALTO DA CORUJA · THAT NIGHT", 0, 3, []),
        ("rival-spare-yard", "Neblina tells Tomé who collects now.", 1, 2.8, [
            ("5.33.01", "Neblina"), ("5.33.02", "Tomé"), ("5.33.03", "Neblina"),
        ]),
        ("rival-black-months", "SIX MONTHS LATER", 0, 3, []),
        ("gang-counter", "Léo pays Ferraz at the DOPA counter.", 3.1, 2, [("5.33.04", "Ferraz")]),
        ("gang-farofa", "Farofa waits by Léo’s bike outside DOPA.", 0, 3.5, []),
        ("rival-black-summer", "THE FOLLOWING SUMMER", 0, 3, []),
        ("rival-takeover", "Léo finally calls Nando.", 1.6, 3, [("5.33.05", "Nando")]),
    ]),
    "rival-kill": ("A cadeira", [
        ("rival-pool-fall", "Neblina walks in after the shot.", 1, 3, [("5.34.01", "Neblina")]),
        ("rival-black-months", "SIX MONTHS LATER", 0, 3, []),
        ("rival-money", "Luana asks about Neblina’s share.", 1, 3, [("5.34.02", "Luana")]),
        ("rival-black-summer", "THE FOLLOWING SUMMER", 0, 3, []),
        ("rival-betrayal", "Farofa backs away as two shots ring out.", 0, 9, []),
        ("gang-boat", "Luana is on the yacht.", 0, 5, []),
        ("rival-takeover", "Nando asks what happened to Neblina.", 1.6, 2, [("5.34.03", "Nando")]),
        ("rival-chair", "Léo sits alone. Farofa stays by the door.", 0, 7.5, []),
    ]),
}


def main():
    manifest = json.loads((STORY / "manifest.json").read_text())
    shot = sorted(rival.WORK.glob("shot-*.mp3"))[0]
    timeline = []
    for ident, (title, scenes) in CUTS.items():
        samples = array("h")
        lines, timed = [], []
        for scene, action, lead, tail, script in scenes:
            start = len(samples) / RATE
            segment = array("h", [0]) * round(lead * RATE)
            for story_id, speaker in script:
                if len(segment) > lead * RATE + 1:
                    segment.extend(array("h", [0]) * (RATE // 2))
                at = start + len(segment) / RATE
                file, _, _, text = manifest[story_id]
                segment.extend(rival.pcm(STORY / file))
                lines.append(dict(storyId=story_id, who=speaker, text=text, start=at, end=start + len(segment) / RATE))
            segment.extend(array("h", [0]) * round(tail * RATE))
            if scene == "rival-betrayal":
                effect = rival.pcm(shot)
                for at in (2.85, 3.55):
                    for i, sample in enumerate(effect, round(at * RATE)):
                        segment[i] = max(-32768, min(32767, segment[i] + sample))
            samples.extend(segment)
            frame = dict(id=scene, action=action, start=start, end=len(samples) / RATE)
            if scene.startswith("rival-black-"):
                frame.update(black=True, cards=[dict(at=0, text=action, length=tail)])
            timed.append(frame)
        raw = samples.tobytes()
        name = f"gang-{ident}-{hashlib.sha256(raw).hexdigest()[:16]}.ogg"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
                        "-i", "-", "-c:a", "libopus", "-b:a", "56k", str(GAME / "audio" / name)], input=raw, check=True)
        for old in (GAME / "audio").glob(f"gang-{ident}-*.ogg"):
            if old.name != name:
                old.unlink()
        timeline.append(dict(id=ident, title=title, audio="audio/" + name, duration=len(samples) / RATE,
                             scenes=timed, lines=lines, music=dict(id="ending-"+ident, src="music/ending-"+ident+".ogg",
                                                                  scene=timed[0]["id"], at=0)))
    (GAME / "gang-timeline.json").write_text(json.dumps(dict(cuts=timeline), ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
