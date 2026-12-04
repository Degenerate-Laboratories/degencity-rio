"""Bake jaw opening for the conversation at the bars from the shipped voice takes.

Run python3 tools/voice/cell-mouth.py after changing the cell dialogue or its recordings.
"""
import json
import math
import re
import subprocess
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAMPAIGN = ROOT / "src/campaign"
SAMPLE_RATE = 8000
FRAME = SAMPLE_RATE // 25


def envelope(clip):
    pcm = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(ROOT / "public/sound/campaign" / clip),
        "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "-",
    ])
    samples = array("h", pcm)
    rms = [math.sqrt(sum(s*s for s in samples[i:i+FRAME]) / FRAME) / 32768
           for i in range(0, len(samples), FRAME)]
    # Leave breaths below the noise floor closed. Normalize each actor's delivery
    # against the 94th percentile so a single loud consonant cannot mute the line.
    floor = .009
    loud = max(floor + .001, sorted(rms)[int(.94 * len(rms))])
    levels = (min(1, max(0, (value-floor) / (loud-floor))) ** .8 for value in rms)
    return "".join(format(round(15*value), "x") for value in levels)


takes = json.loads((CAMPAIGN / "voice-index.json").read_text())
scene = (CAMPAIGN / "police.ts").read_text().split("case Step.Deal:", 1)[1].split("case Step.Truck:", 1)[0]
lines = re.findall(r'c\.say\("([^"]+)","([^"]+)"\)', scene)
if not lines:
    raise ValueError("No spoken lines in the cell deal")
curves = {}
for who, line in lines:
    clip, _ = takes[who + "|" + line]
    curves[clip] = envelope(clip)
(CAMPAIGN / "cell-mouth.json").write_text(json.dumps(curves, indent=2) + "\n")
print(f"{len(curves)} cell takes baked at 25 Hz")
