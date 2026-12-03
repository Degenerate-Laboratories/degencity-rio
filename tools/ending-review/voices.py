"""Plan, record and audition individual editorial cues without changing the game's sound banks."""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BOARD = ROOT / "review/endings"
MANIFEST = BOARD / "voice-takes.json"
CAST = ROOT / "artifacts/private-authoring/voices"
WORK = CAST / "ending-review"
sys.path.insert(0, str(ROOT / "tools/voice"))
import takes

PROVIDERS = {"ElevenLabs": "ElevenLabs", "alpha.pioneers.dev /api/v1/tts": "Pioneer"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sync_script():
    """Keep takes only when scene, speaker and exact spoken text still match."""
    with takes.lock(WORK / "manifest"):
        current = read(MANIFEST)
        prior = {(c["sceneId"], c["id"], c["who"], c["text"]): c for c in current}
        reference = {}
        for c in current:
            sample = c.get("reference")
            if not sample and c.get("take") and not Path(c["take"]["src"]).name.startswith("review-"):
                sample = {**c["take"], "text": c["text"]}
            if sample:
                reference.setdefault(c["who"], (c["provider"], sample))
        index = read(ROOT / "src/campaign/voice-index.json")
        rows = []
        for route in read(BOARD / "scenes.json"):
            for scene in route["scenes"]:
                for line in scene["dialogue"]:
                    who, text = line["who"], line["text"]
                    cue = prior.get((scene["id"], line["id"], who, text))
                    if cue is None:
                        if who not in reference:
                            key = who + "|" + text
                            if key not in index:
                                key = next(k for k in index if k.startswith(who + "|"))
                            name, seconds = index[key][:2]
                            cast_record = read(CAST / "campaign-takes" / (Path(name).stem + ".json"))
                            shutil.copyfile(ROOT / "public/sound/campaign" / name, BOARD / "audio" / name)
                            reference[who] = PROVIDERS[cast_record["tool"]], {
                                "src": "audio/" + name, "seconds": seconds, "text": key.split("|", 1)[1]}
                        provider, sample = reference[who]
                        cue = {"provider": provider, "reference": sample}
                        archived = index.get(who + "|" + text)
                        if archived:
                            name, duration = archived[:2]
                            archive_cue = {**line, "provider": provider, "take": {"src": "audio/" + name}}
                            verified_cast(archive_cue)
                            shutil.copyfile(ROOT / "public/sound/campaign" / name, BOARD / "audio" / name)
                            cue["take"] = {"src": "audio/" + name, "seconds": duration}
                    cue.update(id=line["id"], sceneId=scene["id"], who=who,
                               text=text, direction=line["direction"])
                    verified_cast(cue)
                    rows.append(cue)
        if len({c["id"] for c in rows}) != len(rows):
            raise ValueError("The screenplay has a repeated voice cue ID")
        takes.save(MANIFEST, takes.encode(rows))


def verified_cast(cue):
    # The shipped performance supplies the cast receipt even when the proposed line changes.
    sample = cue.get("reference") or cue["take"]
    sample_text = sample.get("text", cue["text"])
    indexed = read(ROOT / "src/campaign/voice-index.json").get(cue["who"] + "|" + sample_text)
    if not indexed or indexed[0] != Path(sample["src"]).name:
        raise ValueError(f"Archive reference or speaker text differs for {cue['id']}")
    receipt = read(CAST / "campaign-takes" / (Path(sample["src"]).stem + ".json"))
    provider = PROVIDERS[receipt["tool"]]
    if receipt["speaker"] != cue["who"] or provider != cue["provider"]:
        raise ValueError(f"Cast receipt differs for {cue['id']}")
    who = cue["who"]
    if provider == "Pioneer":
        from campaign import ROLES
        selected = read(CAST / ROLES[who] / "candidate.json")
    elif who == "Nando":
        selected = read(CAST / "campaign-audition/selected.json")[who]
    else:
        selected = read(CAST / "story.json")["cast"][who.upper()]
    if selected["voice_id"] != receipt["voice_id"]:
        raise ValueError(f"Cast selection changed for {who}. Review the reference first.")
    return receipt


def recording(cue, receipt):
    prior = receipt["request"]
    provider = cue.get("pickupProvider", cue["provider"])
    voice = receipt["voice_id"]
    if provider != cue["provider"]:
        from campaign import ROLES
        role = ROLES[cue["who"]].split("/")[0]
        cast = read(WORK / "eleven-cast" / role / "selected.json")
        if (provider != "ElevenLabs" or cast["speaker"] != cue["who"] or
                cast["source_voice"] != voice or cast.get("requires_verification", True)):
            raise ValueError("The pickup needs a verified matching synthetic cast reference")
        voice = cast["voice_id"]
    if provider == "ElevenLabs":
        import story
        tags = cue.get("delivery", "")
        spoken = f"[{tags}] {cue['text']}" if tags else cue["text"]
        body = {"text": spoken, "model_id": story.SPEECH, "seed": 71, "language_code": "en"}
    else:
        body = {"text": cue["text"], "voice_id": prior["voice_id"]}
    spec = {"speaker": cue["who"], "script": cue["text"], "provider": provider,
            "voice": voice, "request": body}
    # The same pool-party call appears on two branches with identical delivery.
    folder = WORK / "masters" / hashlib.sha256(takes.encode(spec)).hexdigest()[:16]
    return spec, folder


def render(cue, spec, folder):
    is_eleven = spec["provider"] == "ElevenLabs"
    master = folder / ("master.mp3" if is_eleven else "master.wav")
    with takes.lock(folder):
        receipt_path = folder / "record.json"
        if receipt_path.exists():
            prior = read(receipt_path)
            if any(prior.get(k) != v for k,v in spec.items()) or takes.sha(master.read_bytes()) != prior["sha256"]:
                raise ValueError("The private master or request differs from the recorded receipt")
            return master
        if not master.is_file():
            if is_eleven:
                import story
                raw = story.post("/text-to-speech/" + spec["voice"] + "?output_format=mp3_44100_192",
                                 spec["request"], raw=True)
            else:
                import audition
                raw = audition.post("/api/v1/tts", spec["request"])
            takes.save(master, raw)
        takes.save(receipt_path, takes.encode({**spec, "master": master.name,
                   "permission": "Project-selected synthetic cast; authorized ending-review performance using existing provider credits.",
                   "direction": cue["direction"], "castReference": (cue.get("reference") or cue["take"])["src"],
                   "sha256": takes.sha(master.read_bytes()), "date": date.today().isoformat()}))
    return master


def attach(cue, folder):
    receipt = read(folder / "record.json")
    master = folder / receipt["master"]
    if receipt["script"] != cue["text"] or takes.sha(master.read_bytes()) != receipt["sha256"]:
        raise ValueError("The stored master or script differs from its receipt")
    dest = BOARD / "audio" / ("review-" + folder.name + ".ogg")
    with tempfile.TemporaryDirectory(dir=dest.parent) as work:
        clip = Path(work) / "take.ogg"
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(master), "-af", "loudnorm=I=-18:TP=-2:LRA=11",
                        "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "36k", str(clip)], check=True)
        duration = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                         "format=duration", "-of", "csv=p=0", str(clip)], text=True))
        clip.replace(dest)
    with takes.lock(WORK / "manifest"):
        cues = read(MANIFEST)
        row = next(v for v in cues if v["id"] == cue["id"])
        if row["text"] != cue["text"] or row["who"] != cue["who"]:
            raise ValueError("The editorial cue changed during attachment")
        row["take"] = {"src": "audio/" + dest.name, "seconds": round(duration, 2)}
        takes.save(MANIFEST, takes.encode(cues))


def verify(cues):
    lines = [(sc["id"], l["id"], l["who"], l["text"]) for route in read(BOARD / "scenes.json")
             for sc in route["scenes"] for l in sc["dialogue"]]
    if lines != [(c["sceneId"], c["id"], c["who"], c["text"]) for c in cues]:
        raise ValueError("Voice cues differ from the screenplay order, speaker or words")
    files = set()
    for cue in cues:
        source = BOARD / cue["take"]["src"]
        cast = verified_cast(cue)
        if source.stem.startswith("review-"):
            spec, folder = recording(cue, cast)
            receipt = read(folder / "record.json")
            if source.stem != "review-" + folder.name or any(receipt[k] != value for k, value in spec.items()):
                raise ValueError(f"Wrong take for {cue['id']}")
            if takes.sha((folder / receipt["master"]).read_bytes()) != receipt["sha256"]:
                raise ValueError(f"Master changed for {cue['id']}")
        else:
            verified_cast({key: val for key, val in cue.items() if key != "reference"})
            if source.read_bytes() != (ROOT / "public/sound/campaign" / source.name).read_bytes():
                raise ValueError(f"Archive audio changed for {cue['id']}")
        if source not in files:
            metadata = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "a",
                    "-show_entries", "stream=codec_name,channels,sample_rate:format=duration", "-of", "json", str(source)]))
            if metadata["streams"] != [{"codec_name": "opus", "channels": 1, "sample_rate": "48000"}]:
                raise ValueError(f"Expected mono 48 kHz Opus for {cue['id']}")
            if abs(float(metadata["format"]["duration"]) - cue["take"]["seconds"]) > 0.025:
                raise ValueError(f"Duration differs for {cue['id']}")
        files.add(source)
    print(f"Verified {len(cues)} cue slots, {len(files)} distinct recordings")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("plan", help="Offline cast check and recording brief for every cue")
    commands.add_parser("sync", help="Align the local cue list to the screenplay and reuse matching campaign lines")
    commands.add_parser("verify", help="Verify screenplay, selected cast, source receipts and encoded take metadata")
    for action, help_text in [("record", "Paid provider call for one separately authorized cue"),
                              ("attach", "Attach one reviewed local master to the editorial board")]:
        commands.add_parser(action, help=help_text).add_argument("cue")
    args = parser.parse_args()
    if args.action == "sync":
        sync_script()
        return
    cues = read(MANIFEST)
    if args.action == "verify":
        verify(cues)
        return
    if args.action != "plan":
        cues = [cue for cue in cues if cue["id"] == args.cue]
        if not cues:
            parser.error("Unknown cue ID")
    for cue in cues:
        spec, folder = recording(cue, verified_cast(cue))
        if args.action == "plan":
            status = "exact take" if "take" in cue else "local master" if (folder / "record.json").exists() else "to record"
            print(f"{cue['id']} · {cue['provider']} · {status}\n{cue['who']}: {cue['text']}\n{cue['direction']}\n")
        elif "take" in cue:
            print("Existing exact take:", BOARD / cue["take"]["src"])
        elif args.action == "record":
            print(render(cue, spec, folder))
        else:
            attach(cue, folder)


if __name__ == "__main__":
    main()
