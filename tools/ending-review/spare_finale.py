"""The two spoken yacht scenes shared by both spare endings."""
import importlib
import json
from array import array

rival = importlib.import_module("rival-table")
RATE = rival.RATE
WORK = rival.CAST / "ending-review/spare-finale"
SCENES = (
    ("gang-yacht-party", 8, "Léo's friends and the women from Pluma Dourada dance on the yacht.",
     "On Sundays, Léo took his friends out on the bay. Bruna brought the women from the club.",
     "Aos domingos, Léo levava os amigos pra passear pela baía. Bruna trazia as meninas da boate."),
    ("gang-bruna-date", 12, "Léo and Bruna dance together at sunset.",
     "Léo started dating Bruna, the lead singer at Pluma Dourada. For once, they got to dance to her song together.",
     "Léo começou a namorar a Bruna, a cantora principal da Pluma Dourada. Dessa vez, os dois puderam dançar juntos ao som da música dela."),
)


def narration(cast, plan):
    """Use the same accepted masters in both compilers, independent of their main cast caches."""
    previous = rival.WORK
    try:
        rival.WORK = WORK
        if not plan:
            WORK.mkdir(parents=True, exist_ok=True)
        path = WORK / "record.json"
        record = json.loads(path.read_text()) if path.exists() else {}
        return [rival.trimmed(rival.take("Narrator", en, "warm, unhurried", cast, record, plan))
                for _, _, _, en, _ in SCENES]
    finally:
        rival.WORK = previous


def append_finale(samples, scenes, lines, cast, plan):
    """Keep the samba in the stereo score so the Music setting controls it independently."""
    def seconds(i):
        return round(i / RATE, 5)

    for (scene, duration, action, text, pt), take in zip(SCENES, narration(cast, plan)):
        at = len(samples)
        end = at + duration * RATE
        scenes.append(dict(id=scene, action=action, start=seconds(at), end=seconds(end)))
        voice = rival.gained(take, -22 - rival.level(take))
        first = at + round(.65 * RATE)
        last = first + len(voice)
        if last > end - RATE:
            raise ValueError(f"Narration in {scene} leaves too little room for the dance")
        lines.append(dict(who="Narrator", text=text, pt=pt, start=seconds(first), end=seconds(last)))
        samples.extend(array("h", [0]) * (first - at))
        samples.extend(voice)
        samples.extend(array("h", [0]) * (end - last))
