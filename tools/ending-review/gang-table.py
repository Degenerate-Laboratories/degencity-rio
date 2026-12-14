"""Compile the narrated gang variants of the two Alto da Coruja endings."""
import argparse
import hashlib
import importlib
import json
import subprocess
from array import array
from spare_finale import append_finale
from ending_score import score_for
from ending_sound import mix

rival = importlib.import_module("rival-table")
ROOT, GAME, RATE = rival.ROOT, rival.GAME, rival.RATE
WORK = rival.CAST / "ending-review/gang-table"
STORY = ROOT / "public/sound/story"
FOLEY = ROOT / "src/gyms/combat/assets/audio"


def cue(who, en, pt, direction="", source=None):
    return {"who": who, "text": en, "pt": pt, "direction": direction, "source": source}


def narrator(en, pt):
    return cue("Narrator", en, pt, "low, deliberate, unhurried")


def scene(id, action, *lines, lead=.7, tail=1.2, card=None, black=False, clip=None, effects=()):
    return dict(id=id, action=action, lines=lines, lead=lead, tail=tail,
                card=card, black=black or card is not None, clip=clip, effects=effects)


CUTS = {
    "rival-spare": ("Dia cinco", [
        scene("rival-black-hill", "Léo spares Tomé.", narrator(
            "Léo let Tomé live. He sent Luana down the hill and kept Farofa. Then Neblina told Tomé who he worked for now.",
            "Léo poupou o Tomé. Mandou a Luana descer o morro e ficou com o Farofa. Aí o Neblina disse pro Tomé pra quem ele trabalhava agora."),
            card="ALTO DA CORUJA · THAT EVENING"),
        scene("rival-spare-yard", "Tomé takes orders from Léo.",
            cue("Neblina", "On the fifth you pay Ferraz. Same as always. Bring the rest up here.",
                "Dia cinco tu paga o Ferraz. Igual sempre. Depois traz o resto pra cá.", source="5.33.01"),
            cue("Tomé", "To you?", "Pra tu?", source="5.33.02"),
            cue("Neblina", "To him.", "Pra ele.", source="5.33.03"),
            lead=1, tail=3.2),
        scene("rival-black-months", "The collections have become a routine.", narrator(
            "Tomé still collected the money. Now he brought it to Léo, and every fifth Léo took Ferraz his share at the police station.",
            "Tomé ainda recolhia o dinheiro. Agora entregava pro Léo, e todo dia cinco o Léo levava a parte do Ferraz na delegacia."),
            card="SIX MONTHS LATER"),
        scene("gang-counter", "Léo passes the envelope to Ferraz.",
            cue("Ferraz", "It's all here.", "Tá tudo aqui.", source="5.33.04"), lead=3.15, tail=2),
        scene("gang-farofa", "Farofa is waiting on the pavement by Léo's bike.", lead=0, tail=3.5),
        scene("rival-takeover", "Léo calls Nando from the table.",
            cue("Nando", "Six months, Léo. Now you remember my number?", "Seis meses, Léo. Agora tu lembra do meu número?", source="5.33.05"),
            cue("Léo", "I know, irmão. Come up for supper. Bring Dani.", "Eu sei, irmão. Sobe pra jantar. Traz a Dani.", "quietly, trying to repair a friendship"), lead=1.75, tail=2),
        scene("rival-black-summer", "Léo still pays Ferraz, and his friends come back.", narrator(
            "By the next summer, Léo was still carrying the envelope. At night, his friends came up to eat.",
            "No verão seguinte, o Léo ainda carregava o envelope. De noite, os amigos dele subiam pra jantar."),
            card="THE FOLLOWING SUMMER"),
        scene("rival-spare-feast", "Léo and his friends eat together. Tomé pours and Farofa rests his head on Léo's knee.",
            cue("Léo", "Sit down, Nando. That chair's got your name on it.", "Senta, Nando. Essa cadeira aí é tua.", "warm, smiling"),
            lead=1.7, tail=9, effects=(("laughter", 8.7),)),
        scene("rival-black-fate", "Léo kept his friends and Farofa. Ferraz still gets paid.", narrator(
            "Farofa slept at Léo's side. Luana never came back. And on the fifth, Ferraz always knew who would knock.",
            "Farofa dormia do lado do Léo. A Luana nunca voltou. E no dia cinco, o Ferraz sempre sabia quem ia bater na porta."),
            black=True, tail=2),
    ]),
    "rival-kill": ("A cadeira", [
        scene("rival-pool-fall", "Léo fires at Tomé. Tomé falls beside the rug.", lead=0, tail=5.88,
            effects=(("room", 2.20), ("room-low", 2.63), ("room-end", 3.06),
                     ("fall", 3.46), ("settle", 3.70), ("soft", 3.94))),
        scene("gang-tome-last", "Tomé holds Luana's hand as he dies.",
            cue("Tomé", "Luana… leave the window open.", "Luana… deixa a janela aberta.", "weak, tender, pausing for breath"),
            lead=1.25, tail=2, clip="gang-tome-last"),
        scene("gang-luana-grief", "Luana cries over Tomé. Neblina watches from the door.",
            cue("Luana", "Tomé. Look at me, amor.", "Tomé. Olha pra mim, amor.", "voice breaking, through tears"),
            cue("Neblina", "Done.", "Pronto.", source="5.34.01"), lead=1.45, tail=2.5, clip="gang-luana-grief"),
        scene("rival-black-chair", "The crews recognize Léo as the new boss.", narrator(
            "Léo had killed Tomé. By supper, the Corujas and the Marimbondos were calling Léo boss. Both crews still had a claim on the money.",
            "Léo tinha matado o Tomé. Na hora da janta, os Corujas e os Marimbondos já chamavam o Léo de chefe. Os dois bondes ainda tinham parte no dinheiro."),
            card="ALTO DA CORUJA · THAT NIGHT"),
        scene("rival-inherits", "Eight at the table. Farofa lies at Léo's feet.", lead=0, tail=7,
            clip="gang-full-table", effects=(("laughter", 1.2),)),
        scene("rival-black-months", "Both crews have been splitting the collections.", narrator(
            "For six months, Léo and Neblina split the money down the middle. Four people still ate at the big table. Then Luana asked Léo for the other half.",
            "Por seis meses, o Léo e o Neblina dividiram o dinheiro no meio. Quatro pessoas ainda jantavam na mesa grande. Aí a Luana pediu pro Léo a outra metade."),
            card="SIX MONTHS LATER"),
        scene("gang-four", "Léo, Luana, Neblina and Tiziu eat together for the last time.", lead=0, tail=5.1),
        scene("rival-money", "After dinner, Luana counts out the two shares in private.",
            cue("Luana", "Why does he get half?", "Metade é dele por quê?", source="5.34.02"),
            cue("Léo", "Neblina and Tiziu came up that hill with me.", "O Neblina e o Tiziu subiram aquele morro comigo.", "holding back"),
            cue("Luana", "I want their half too, Léo. Get rid of them and it's all yours.", "Eu quero a metade deles também, Léo. Dá um fim nos dois e fica tudo pra tu.", "low and deliberate, a demand"),
            cue("Léo", "He gave me a place at his table. I'm still going.", "Ele me deu um lugar na mesa dele. Eu vou mesmo assim.", "quiet, looking away"), lead=1.6, tail=2.3),
        scene("gang-black-tabajaras", "Léo goes to see his former partners.", narrator(
            "That night Léo went to Neblina's place. Tiziu let him in, the way he'd done a dozen times before.",
            "Naquela noite o Léo foi na casa do Neblina. O Tiziu deixou ele entrar, como já tinha feito tantas vezes."),
            card="TABAJARAS · LATER THAT NIGHT"),
        scene("gang-visit", "Tiziu opens the door and Léo steps inside.", lead=0, tail=6.79, clip="gang-neblina-door"),
        scene("gang-shots", "Léo shoots Tiziu and Neblina.", lead=0, tail=5.8,
            clip="gang-neblina-shots", effects=(("roof", 2.00), ("fall", 3.00), ("roof-end", 3.05),
                                                ("soft", 3.18), ("fall", 3.97), ("settle", 4.43))),
        scene("gang-neblina-last", "Neblina recognizes the friend who killed him.",
            cue("Neblina", "I let you in, irmão.", "Eu te deixei entrar, irmão.", "breathless, betrayed"),
            lead=1.25, tail=3, clip="gang-neblina-last"),
        scene("rival-black-table", "Léo returns to Alto da Coruja. Nando has heard the news.", narrator(
            "Léo killed Tiziu and Neblina. He took their share. By the time he got back to the table, Nando was calling.",
            "O Léo matou o Tiziu e o Neblina. Ficou com a parte dos dois. Quando chegou de volta na mesa, o Nando já tava ligando."),
            card="ALTO DA CORUJA · THAT NIGHT"),
        scene("rival-takeover", "Nando calls. Léo says what he did.",
            cue("Nando", "They're saying Neblina's dead. Tell me it wasn't you.", "Tão falando que o Neblina morreu. Me diz que não foi tu.", source="5.34.03"),
            cue("Léo", "It was me.", "Fui eu.", "plain and still"),
            cue("Nando", "They were your friends, Léo.", "Eles eram teus amigos, Léo.", "hurt, as if deciding to hang up"), lead=1.75, tail=2),
        scene("rival-black-summer", "Nobody from the old crew comes for supper.", narrator(
            "By the next summer, only Léo and Luana still ate at that table. She wanted the yacht. He bought it for her.",
            "No verão seguinte, só o Léo e a Luana ainda jantavam naquela mesa. Ela queria o iate. Ele comprou pra ela."),
            card="THE FOLLOWING SUMMER"),
        scene("gang-two", "Léo and Luana eat far apart. Farofa lies at the doorway.",
            cue("Luana", "The boat next, Léo. I want the boat.", "Agora o barco, Léo. Eu quero o barco.", "cold, bored"),
            lead=1.6, tail=3.2),
        scene("gang-boat", "Luana goes to the yacht alone.", lead=0, tail=5),
        scene("rival-chair", "Léo calls Farofa to the empty chair. Farofa backs away.",
            cue("Léo", "Come on, Farofa. There’s room up here.", "Vem, Farofa. Tem lugar aqui.", "quiet, trying to sound warm"),
            lead=.85, tail=7.8, effects=(("whimper", 4.25),)),
        scene("rival-black-fate", "Léo's money cannot bring his friends back.", narrator(
            "Luana stayed on the boat. Léo ate alone. Even Farofa kept to the doorway.",
            "A Luana ficou no barco. O Léo jantava sozinho. Até o Farofa ficava só na porta."),
            black=True, tail=2.7),
    ]),
}


def retrim(pcm):
    return rival.gained(pcm, -22 - rival.level(pcm))


def scene_effects(base):
    """Keep the original tail. Give each cue an immediate attack and a short room reflection."""
    tail = rival.pcm(base / "shot-3a73754d7f589412.mp3")
    effects = {}
    for name, speed, level, reflection in (
        ("room", 1, -4, .038), ("room-low", .964, -5.5, .042), ("room-end", 1.016, -4, .036),
        ("roof", .98, -4.5, .081), ("roof-end", 1.01, -4, .074),
    ):
        direct = array("h", rival.run("ffmpeg", "-v", "error", "-i", str(FOLEY / "p226_world.ogg"),
                                     "-af", f"aresample={RATE},asetrate={round(RATE * speed)}",
                                     "-ar", str(RATE), "-ac", "1", "-f", "s16le", "-").stdout)
        mix = array("i", [0]) * len(tail)
        for pcm, db, delay in ((direct, level, 0), (tail, 6, 0), (direct, level - 16, reflection)):
            for i, sample in enumerate(rival.gained(pcm, db), round(delay * RATE)):
                mix[i] += sample
        effects[name] = rival.gained(mix, 0)
    # Successive contacts in tomeFall, sideFall and neblinaFall, quieter than the reports.
    for name, source, db in (("fall", "impact_punch_medium_003", -9),
                             ("settle", "impact_soft_medium_000", -13), ("soft", "impact_soft_medium_001", -18)):
        effects[name] = rival.gained(rival.pcm(FOLEY / f"{source}.ogg"), db)
    return effects


def compile_cuts(record, plan, casts, voices):
    manifest = json.loads((STORY / "manifest.json").read_text())
    for id, (title, scenes) in CUTS.items():
        samples, lines, timed = array("h"), [], []
        for spec in scenes:
            start = len(samples) / RATE
            segment = array("h", [0]) * round(spec["lead"] * RATE)
            for i, line in enumerate(spec["lines"]):
                who, text, source = line["who"], line["text"], line["source"]
                if i:
                    segment.extend(array("h", [0]) * round((1.1 if spec["id"] == "gang-luana-grief" else .51) * RATE))
                if source:
                    file, _, _, recorded = manifest[source]
                    if recorded != text:
                        raise ValueError(f"{source} is not the scripted line")
                    sound = retrim(rival.trimmed(rival.pcm(STORY / file)))
                else:
                    sound = retrim(rival.trimmed(rival.take(who, text, line["direction"], casts, record, plan)))
                at = start + len(segment) / RATE
                segment.extend(sound)
                result = dict(who=who, text=text, pt=line["pt"], start=round(at, 4),
                              end=round(start + len(segment) / RATE, 4))
                result["storyId" if source else "mouth"] = source or rival.mouth(sound)
                lines.append(result)
            segment.extend(array("h", [0]) * round(spec["tail"] * RATE))
            for name, when in spec["effects"]:
                effect = voices[name]
                for i, sample in enumerate(effect[:max(0, len(segment) - round(when * RATE))], round(when * RATE)):
                    segment[i] = max(-32768, min(32767, segment[i] + sample))
            samples.extend(segment)
            end = len(samples) / RATE
            frame = dict(id=spec["id"], action=spec["action"], start=round(start, 4), end=round(end, 4))
            if spec["black"]:
                frame["black"] = True
            if spec["card"]:
                frame["cards"] = [dict(at=0, text=spec["card"], length=round(end - start, 4))]
            if spec["clip"]:
                name, at = spec["clip"] if isinstance(spec["clip"], tuple) else (spec["clip"], 0)
                clip = GAME / "clips" / f"{name}.mp4"
                if clip.exists():
                    length = float(rival.run("ffprobe", "-v", "error", "-show_entries", "format=duration",
                                             "-of", "csv=p=0", str(clip)).stdout)
                    frame["clip"] = dict(src=f"clips/{clip.name}", at=at, length=round(min(length, end - start - at), 4))
            timed.append(frame)
        if id == "rival-spare":
            append_finale(samples, timed, lines, casts, plan)
        variant = id.replace("rival-", "gang-")
        raw = mix(variant, samples, timed)
        filename = f"gang-{id}-{hashlib.sha256(raw).hexdigest()[:16]}.ogg"
        print(f"{title}: {len(timed)} scenes, {len(lines)} voiced cues, {len(samples) / RATE:.1f} seconds")
        if not plan and not (GAME / "audio" / filename).exists():
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
                            "-i", "pipe:0", "-c:a", "libopus", "-b:a", "56k", str(GAME / "audio" / filename)],
                           input=raw, check=True)
        music = score_for(variant, timed)
        yield dict(id=id, title=title, audio="audio/" + filename, duration=round(len(samples) / RATE, 4),
                   scenes=timed, lines=lines, music=music)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", action="store_true")
    args = parser.parse_args()
    WORK.mkdir(parents=True, exist_ok=True)
    rival.WORK = WORK
    path = WORK / "record.json"
    record = json.loads(path.read_text()) if path.exists() else {}
    casts = rival.voices()
    story_voices = json.loads((rival.CAST / "story.json").read_text())["cast"]
    casts["Neblina"] = ("Pioneer", story_voices["NEBLINA"]["voice_id"], {})
    base = rival.CAST / "ending-review/rival-table"
    effects = {
        **scene_effects(base),
        "laughter": rival.gained(rival.pcm(next(base.glob("laughter-*.mp3"))), -6),
        "whimper": rival.gained(rival.pcm(rival.CAST.parent / "sounds/ransom-call/whimper.mp3"), -5),
    }
    cuts = list(compile_cuts(record, args.plan, casts, effects))
    if not args.plan:
        timeline = GAME / "gang-timeline.json"
        prior = json.loads(timeline.read_text())["cuts"]
        staged = timeline.with_suffix(".json.pending")
        staged.write_text(json.dumps({"cuts": cuts}, ensure_ascii=False, indent=2) + "\n")
        staged.replace(timeline)
        current = {cut["audio"] for cut in cuts}
        for old in prior:
            if old["audio"] not in current:
                (GAME / old["audio"]).unlink(missing_ok=True)


if __name__ == "__main__":
    main()
