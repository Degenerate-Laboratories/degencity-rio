"""Cut clearer George narration into the five original campaign films."""
import argparse
import hashlib
import importlib
import json
import shutil
import subprocess
from array import array
from spare_finale import append_finale
from ending_score import score_for
from ending_sound import mix

rival = importlib.import_module("rival-table")
GAME, RATE = rival.GAME, rival.RATE
WORK = rival.CAST / "ending-review/narration-pass"
BRIDGES = {
    "deadline": {
        "deadline-later": (
            "That night, Tomé's bomb killed Léo. After the funeral Nando hung Léo's key by the door.",
            "Naquela noite, a bomba do Tomé matou o Léo. Depois do enterro, o Nando pendurou a chave do Léo do lado da porta."),
        "deadline-fate": (
            "Luana stayed with Tomé. Farofa was still tied up by the kennel.",
            "A Luana ficou com o Tomé. O Farofa ainda tava amarrado no canil."),
    },
    "ransom": {
        "ransom-later": (
            "Léo paid the ransom and got Farofa back. Luana chose to stay with Tomé.",
            "O Léo pagou o resgate e trouxe o Farofa de volta. A Luana escolheu ficar com o Tomé."),
    },
    "police": {
        "police-night": (
            "Ferraz called the raid a success. His report left Léo out. By midnight, Léo and Farofa were locked up at Posto Six.",
            "O Ferraz disse que a operação foi um sucesso. O nome do Léo ficou fora do relatório. À meia-noite, Léo e Farofa tavam presos no Posto Seis."),
        "police-luana-fate": (
            "Bastos kept Ícaro's folder, and the march was stopped. Tomé kept the hill. On the fifth, he paid Ferraz again.",
            "O Bastos ficou com a pasta do Ícaro, e a marcha foi impedida. O Tomé ficou com o morro. No dia cinco, pagou o Ferraz de novo."),
    },
    "rival-spare": {
        "rival-black-hill": (
            "Léo went up the hill for Farofa. He spared Tomé, sent Luana away, and made a deal with Aurélio to run the hill together.",
            "O Léo subiu o morro pelo Farofa. Poupou o Tomé, mandou a Luana embora e fez um acordo com o Aurélio pra mandar no morro junto."),
        "rival-black-months": (
            "Six months later, Tomé was still collecting. Now he brought the money to Léo, who gave Aurélio's crew their half.",
            "Seis meses depois, o Tomé ainda recolhia o dinheiro. Agora levava pro Léo, que dava a metade pro bonde do Aurélio."),
        "rival-black-summer": (
            "Léo kept his deal with Aurélio. The people who helped him still had a place at his table.",
            "O Léo manteve o acordo com o Aurélio. Quem ajudou ele ainda tinha lugar na mesa."),
    },
    "rival-kill": {
        "rival-black-table": (
            "Léo killed Aurélio and Valmir, the men who helped him take the hill. He kept their share.",
            "O Léo matou o Aurélio e o Valmir, os caras que ajudaram ele a tomar o morro. Ficou com a parte dos dois."),
        "rival-black-fate": (
            "Luana got the boat. Léo kept the money. On his own terrace, he ate alone.",
            "A Luana ganhou o barco. O Léo ficou com o dinheiro. No próprio terraço, ele jantava sozinho."),
    },
}


def seconds(sample):
    return round(sample / RATE, 5)


def compile_cut(cut, prior, cast, record, plan):
    old_track = rival.pcm(prior / cut["audio"].split("/")[-1])
    out, scenes, lines = array("h"), [], []
    for scene in cut["scenes"]:
        a, b = (round(scene[key] * RATE) for key in ("start", "end"))
        frame, segment = {**scene}, old_track[a:b]
        script = BRIDGES[cut["id"]].get(scene["id"])
        dialogue = [line for line in cut["lines"] if a <= round(line["start"] * RATE) < b]
        start = len(out)
        shift = seconds(start - a)
        if script:
            assert scene.get("black") and all(line["who"] == "Narrator" for line in dialogue)
            old = dialogue[0] if dialogue else None
            assert len(dialogue) <= 1
            lead = round(old["start"] * RATE) - a if old else min(round(.75 * RATE), len(segment))
            end = round(old["end"] * RATE) - a if old else lead
            text, pt = script
            body = rival.trimmed(rival.take("Narrator", text, "low, direct, measured", cast, record, plan))
            voice = rival.gained(body, -22 - rival.level(body))
            line_start = start + lead
            segment = segment[:lead] + voice + segment[end:]
            voice_end = line_start + len(voice)
            lines.append(dict(who="Narrator", text=text, pt=pt, start=seconds(line_start), end=seconds(voice_end)))
            cards = []
            for card in scene.get("cards", []):
                local_end = seconds(voice_end - start)
                if card["text"].startswith(("LÉO ·", "LUANA ·")):
                    # Fate cards follow the words when this black previously had no voice.
                    cards.append({**card, "at": round(card["at"] + (len(voice) / RATE + .8 if old is None else 0), 5)})
                else:
                    cards.append({**card, "length": max(card.get("length", 3), local_end - card["at"] + .25)})
            if cards:
                frame["cards"] = cards
        else:
            lines.extend({**line, "start": round(line["start"] + shift, 5),
                          "end": round(line["end"] + shift, 5)} for line in dialogue)
        out.extend(segment)
        scenes.append({**frame, "start": seconds(start), "end": seconds(len(out))})

    if cut["id"] == "rival-spare":
        append_finale(out, scenes, lines, cast, plan)
    cut = {**cut, "music": score_for(cut["id"], scenes)}
    raw = mix(cut["id"], out, scenes)
    filename = f'{cut["id"]}-narrated-{hashlib.sha256(raw).hexdigest()[:16]}.ogg'
    if not plan and not (GAME / "audio" / filename).exists():
        staged = GAME / "audio" / filename.replace(".ogg", ".pending.ogg")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i",
                        "pipe:0", "-c:a", "libopus", "-b:a", "56k", str(staged)], input=raw, check=True)
        staged.replace(GAME / "audio" / filename)
    print(f'{cut["id"]}: {sum(line["who"] == "Narrator" for line in lines)} narrator cues, {seconds(len(out)):.1f}s')
    return {**cut, "audio": "audio/" + filename, "scenes": scenes, "lines": lines, "duration": seconds(len(out))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", action="store_true")
    args = parser.parse_args()
    prior = WORK / "prior"
    prior.mkdir(parents=True, exist_ok=True)
    live = GAME / "timeline.json"
    source = prior / "timeline.json"
    if not source.exists():
        doc = json.loads(live.read_text())
        if any("-narrated-" in cut["audio"] for cut in doc["cuts"]):
            raise SystemExit(f"Restore the original films in {prior} before recutting the narrated films.")
        for cut in doc["cuts"]:
            audio = GAME / cut["audio"]
            shutil.copyfile(audio, prior / audio.name)
        shutil.copyfile(live, source)
    bases = json.loads(source.read_text())["cuts"]
    cast = rival.voices()
    rival.WORK = WORK
    record_path = WORK / "record.json"
    record = json.loads(record_path.read_text()) if record_path.exists() else {}
    cuts = [compile_cut(cut, prior, cast, record, args.plan) for cut in bases]
    if not args.plan:
        old = json.loads(live.read_text())["cuts"]
        staged = live.with_suffix(".json.pending")
        staged.write_text(json.dumps({"cuts": cuts}, ensure_ascii=False, indent=2) + "\n")
        staged.replace(live)
        current = {cut["audio"] for cut in cuts}
        for cut in old:
            if cut["audio"] not in current:
                (GAME / cut["audio"]).unlink(missing_ok=True)


if __name__ == "__main__":
    main()
