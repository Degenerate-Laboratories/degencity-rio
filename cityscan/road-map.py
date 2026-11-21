"""Draw cityscan/out/road-audit.json as a map: roads in grey, the coast in blue, issues coloured by type."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
COLOURS = {"blocked": (255, 40, 60), "jolt": (255, 170, 0), "no asphalt": (200, 60, 255), "dead end": (0, 220, 255)}
MAJOR = {"motorway", "trunk", "primary"}


def main(size=2400):
    audit = json.loads((HERE / "out/road-audit.json").read_text())
    b = audit["bounds"]
    scale = size / max(b["maxX"] - b["minX"], b["maxZ"] - b["minZ"])
    at = lambda x, z: ((x - b["minX"]) * scale, (z - b["minZ"]) * scale)
    image = Image.new("RGB", (round((b["maxX"] - b["minX"]) * scale), round((b["maxZ"] - b["minZ"]) * scale)), (18, 26, 30))
    draw = ImageDraw.Draw(image)
    for line in audit["coast"]:
        draw.line([at(line[i], line[i + 1]) for i in range(0, len(line), 2)], fill=(60, 120, 170), width=2)
    for kind, flat in audit["roads"]:
        major = kind in MAJOR
        draw.line([at(flat[i], flat[i + 1]) for i in range(0, len(flat), 2)], fill=(150, 150, 140) if major else (70, 76, 76), width=3 if major else 1)
    for issue in reversed(audit["issues"]):  # worst drawn last, on top
        (x0, y0), (x1, y1) = at(issue["from"]["x"], issue["from"]["z"]), at(issue["to"]["x"], issue["to"]["z"])
        colour = COLOURS[issue["type"]]
        draw.line([(x0, y0), (x1, y1)], fill=colour, width=5 if issue["kind"] in MAJOR else 3)
        if issue["metres"] < 6:
            draw.ellipse([x0 - 3, y0 - 3, x0 + 3, y0 + 3], fill=colour)
    for k, (name, colour) in enumerate(COLOURS.items()):
        draw.rectangle([16, 16 + 26 * k, 36, 32 + 26 * k], fill=colour)
        draw.text((44, 18 + 26 * k), name, fill=(235, 235, 225))
    out = HERE / "out/road-audit.png"
    image.save(out)
    print(out)


if __name__ == "__main__":
    main(*map(int, sys.argv[1:]))
