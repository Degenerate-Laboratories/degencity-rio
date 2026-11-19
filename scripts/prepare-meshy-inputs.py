"""Extract aligned front and back body views from verified original Rio cast sheets."""

import argparse
import hashlib
import json
from pathlib import Path

import PIL
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SOURCES = json.loads(Path(__file__).with_name("cast-sources.json").read_text(encoding="utf-8"))
WIDTH = 360


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepare(source_dir):
    output = ROOT / "artifacts/meshy-inputs"
    for item in SOURCES:
        if digest(source_dir / item["source"]) != item["sha256"]:
            raise ValueError(f"Unexpected original sheet for {item['label']}")

    output.mkdir(parents=True, exist_ok=True)
    stage = Image.new("RGB", (840, 1110), "#262929")
    proof = ImageDraw.Draw(stage)
    people = []
    for index, person in enumerate(SOURCES):
        folder = output / person["id"]
        folder.mkdir(exist_ok=True)
        x, y = (index % 3) * 280, (index // 3) * 370
        proof.text((x + 6, y + 3), person["label"], fill="white")
        entry = {key: person[key] for key in ["id", "label", "source", "sha256"]}
        entry["views"] = []
        with Image.open(source_dir / person["source"]) as sheet:
            if sheet.size != (1536, 1024):
                raise ValueError(f"Unexpected original dimensions for {person['id']}")
            for col, role in enumerate(["front", "back"]):
                left = person[role + "Left"]
                box = (left, 0, left + WIDTH, sheet.height)
                image = sheet.crop(box)
                target = folder / (role + ".png")
                image.save(target, format="PNG", optimize=True)
                entry["views"].append({
                    "view": role, "file": str(target.relative_to(output)), "sourceCropLTRB": box,
                    "width": image.width, "height": image.height, "sha256": digest(target),
                })
                thumb = image.copy()
                thumb.thumbnail((125, 325), Image.Resampling.LANCZOS)
                stage.paste(thumb, (x + col * 134 + 10, y + 22))
                proof.text((x + col * 134 + 10, y + 348), role, fill="#dce8e8")
        people.append(entry)
    stage.save(output / "proof.jpg", quality=93)
    metadata = {
        "tool": "scripts/prepare-meshy-inputs.py", "pillow": PIL.__version__, "sourceDimensions": [1536,1024],
        "transform": "Lossless PNG rectangular crop in source pixels. Full source height and original scale and facing.",
        "proof": "proof.jpg", "people": people,
    }
    (output / "sources.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(people)*2} views and proof sheet in {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originals", type=Path, help="Directory containing the original nine user-supplied PNGs")
    prepare(parser.parse_args().originals)
