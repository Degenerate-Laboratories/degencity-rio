"""Package each verified cast mix with the visuals the offline campaign player uses."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]
REVIEW = ROOT / "review/endings"
GAME = ROOT / "public/film/endings"
INSERTS = ROOT / "artifacts/private-authoring/ending-film/inserts.json"


def load(path):
    return json.loads(path.read_text())


def package(partial):
    catalog = {r["id"]: r for r in load(REVIEW / "scenes.json")}
    inserts = load(INSERTS) if INSERTS.exists() else {}
    if (GAME / "clips/police-crossing.mp4").is_file():
        inserts["police-crossing"] = {"at": 0}
    # A finished world cut has its own timed performance and soundtrack. Keep
    # its picture edit when rebuilding the other routes from editorial reads.
    released = GAME / "timeline.json"
    locked = {c["id"]: c for c in load(released)["cuts"] if c.get("pictureLocked")} if released.exists() else {}
    cuts = []
    (GAME / "audio").mkdir(parents=True, exist_ok=True)
    for mix in load(REVIEW / "ending-audio.json")["cuts"]:
        if mix["id"] in locked:
            cuts.append(locked[mix["id"]])
            continue
        route = catalog[mix["route"]]
        branch = {"rival-kill": "Tomé dies", "rival-spare": "Tomé lives"}.get(mix["id"])
        scenes = [s for s in route["scenes"] if s.get("branch") in (None, branch)]
        expected = [(s["id"], l["who"], l["text"]) for s in scenes for l in s["dialogue"]]
        actual = [(l["sceneId"], l["who"], l["text"]) for l in mix["lines"]]
        if expected != actual or [s["id"] for s in scenes] != [s["id"] for s in mix["scenes"]]:
            if partial:
                print("Awaiting revised cast mix:", mix["id"])
                continue
            raise ValueError("Outdated cast mix for " + mix["id"])
        media = Path(mix["src"])
        shutil.copyfile(REVIEW / media, GAME / "audio" / media.name)
        timed_scenes = []
        for scene, timing in zip(scenes, mix["scenes"], strict=True):
            key = scene["id"]
            out = {**timing, "action": scene["action"]}
            card = {"rival-table": "Day 1 · Late afternoon", "rival-inherits": "The night Tomé died",
                    "rival-takeover": "Six months later", "rival-chair": "The following summer"}.get(key)
            if card:
                out["cards"] = [{"at": 0, "text": card}]
            if key == "rival-inherits":
                desk = next(l for l in mix["lines"] if l.get("cueId") == "rival-inherits-leo")
                out["cards"].append({"at": round(desk["end"] - timing["start"] + .24, 4), "text": "Over the following weeks"})
            if key in inserts:
                clip = Path("clips") / (key + ".mp4")
                info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
                    "-show_entries", "stream=codec_name,duration", "-of", "json", GAME / clip]))["streams"][0]
                if info["codec_name"] != "h264":
                    raise ValueError("Expected H.264: " + key)
                at = float(inserts[key]["at"])
                if not 0 <= at < timing["end"] - timing["start"]:
                    raise ValueError("Insert lies outside scene: " + key)
                out["clip"] = {"src": clip.as_posix(), "at": at, "length": float(info["duration"])}
            timed_scenes.append(out)
        title = {"rival-kill": "The Chair", "rival-spare": "Home with Farofa"}.get(mix["id"], route["title"])
        cuts.append({"id": mix["id"], "title": title, "duration": mix["duration"], "audio": "audio/" + media.name,
                     "lines": [{k: l[k] for k in ("who", "text", "start", "end", "awaitingVoice") if k in l} for l in mix["lines"]],
                     "scenes": timed_scenes})
    if not cuts or (not partial and len(cuts) != 5):
        raise ValueError("Campaign requires five distinct ending cuts")
    tmp = GAME / "timeline.json.tmp"
    tmp.write_text(json.dumps({"cuts": cuts}, ensure_ascii=False, indent=2) + "\n")
    tmp.replace(GAME / "timeline.json")
    print("Packaged", ", ".join(c["id"] for c in cuts))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--partial", action="store_true", help="Preview only the cuts with certified current audio")
    package(parser.parse_args().partial)
