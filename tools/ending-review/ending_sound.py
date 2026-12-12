"""Picture-locked effects and location sound in the dialogue stem, independent of Music."""
from pathlib import Path
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
FOLEY = ROOT / "artifacts/private-authoring/music/closing-20261212/foley"
COAST = ROOT / "public/sound/coast"
RATE = 48000


def read(path):
    # Decode to float first so intersample peaks survive until the gain adjustment.
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path), "-af",
                                   "highpass=f=46,lowpass=f=10500", "-ac", "1", "-ar",
                                   str(RATE), "-f", "f32le", "-"])
    return np.frombuffer(raw, dtype="<f4")


def ring():
    # The same two notes and double ring as src/client/phone-ring.ts.
    t = np.arange(round(.96 * RATE)) / RATE
    envelope = np.zeros_like(t)
    for start in (0, .48):
        elapsed = t - start
        envelope += (1 - np.exp(-np.maximum(0, elapsed) / .014)) * np.exp(-np.maximum(0, elapsed - .29) / .025)
    return envelope * sum(np.sin(2 * np.pi * hz * t) for hz in (659.25, 880))


def mix(name, samples, scenes):
    marks = {s["id"]: s["start"] for s in scenes}
    sound = np.frombuffer(samples, dtype="<i2").astype("f4") / 32768
    # The five older cuts were recorded hotter than the Tabajaras cast.
    trim = {"ransom": -2.5, "rival-kill": -2.5, "police": -1.4, "deadline": -1, "rival-spare": -1.5}
    sound *= 10 ** (trim.get(name, 0) / 20)

    def place(source, scene, offset, level, length=None, fade=.005, seek=0):
        left = round((marks[scene] + offset) * RATE)
        size = min(len(sound) - left, round(length * RATE) if length else len(source))
        data = source[round(seek * RATE):round(seek * RATE) + size].copy()
        assert left >= 0 and len(data) == size and size > 0
        # Location beds use RMS. Short physical contacts use their peak.
        ref = np.sqrt(np.mean(data**2)) if length else np.max(np.abs(data))
        data *= 10 ** (level / 20) / ref
        edge = min(round(fade * RATE), size // 2)
        ramp = np.linspace(0, 1, edge)
        data[:edge] *= ramp
        data[-edge:] *= ramp[::-1]
        sound[left:left + size] += data

    def bed(file, scene, offset, length, db, seek=0):
        place(read(COAST / (file + ".ogg")), scene, offset, db, length, .65, seek)

    def effect(file, scene, offset, db):
        place(read(FOLEY / (file + ".mp3")), scene, offset, db)

    if name == "deadline":
        bed("surf_far", "deadline-clock", 0, 23.3, -38)
        bed("wind", "deadline-fate", .1, 9, -44)
    elif name == "ransom":
        bed("palms", "ransom-earn", 0, 23, -40)
        effect("cloth-bag", "ransom-handover", 1.12, -12)
        effect("envelope", "ransom-handover", 7.84, -16)
    elif name == "police":
        bed("wind", "police-crossing", 0, 39.2, -36, 4)
        effect("bracelets", "police-cuffs", 5.38, -14)
        effect("envelope", "police-payment", 3.57, -12)
        bed("boat_lap", "police-rail", .4, 32.3, -43)
    elif name == "rival-kill":
        bed("wind", "rival-pool-fall", 0, 18, -42)
        bed("crickets", "rival-decision", 3.9, 14.3, -42)
        effect("glasses", "rival-betrayal", .97, -20)
        bed("wind", "rival-chair", 0, 25.6, -42, 18)
    elif name == "gang-kill":
        bed("wind", "rival-pool-fall", 0, 19.9, -42)
        bed("crickets", "gang-visit", 0, 19.6, -41, 12)
        place(ring(), "rival-takeover", .08, -21)
        bed("boat_lap", "gang-boat", 0, 5.2, -37, 8)
        bed("wind", "rival-chair", 0, 19.8, -43, 21)
    if name.endswith("-spare"):
        if name == "gang-spare":
            effect("envelope", "gang-counter", 1.06, -14)
            effect("glasses", "rival-spare-feast", 8.41, -16)
        else:
            effect("chair", "rival-spare-table", 7.32, -17)
            effect("glasses", "rival-spare-feast", 3.32, -18)
        # Let the bay arrive under the final card, before the chorus.
        bed("boat_lap", "gang-yacht-party", -3, 23, -44, 4)
    if np.max(np.abs(sound)) > .99:
        raise ValueError(f"Peak too high in {name}")
    return np.rint(sound * 32768).astype("<i2").tobytes()
