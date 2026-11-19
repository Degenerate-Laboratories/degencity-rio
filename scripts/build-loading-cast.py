"""Encode the nine approved loading slides from the original art sheets."""

import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCES = json.loads(Path(__file__).with_name("cast-sources.json").read_text(encoding="utf-8"))
SLIDES = [(s["id"], s["label"], s["source"], s["sha256"]) for s in SOURCES]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(source):
    for _, _, name, expected in SLIDES:
        if digest(source / name) != expected:
            raise ValueError(f"Unexpected source SHA-256 for {name}")

    output = ROOT / "public" / "loading"
    output.mkdir(parents=True, exist_ok=True)
    manifest = []
    for slug, label, name, _ in SLIDES:
        target = output / f"{slug}.webp"
        with Image.open(source / name) as image:
            slide = image.convert("RGB")
            slide.thumbnail((1280, 1024), Image.Resampling.LANCZOS)
            slide.save(target, "WEBP", quality=75, method=6)
        manifest.append({
            "id": slug, "label": label, "src": f"loading/{target.name}",
            "width": slide.width, "height": slide.height,
        })
    (output / "cast.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"{len(manifest)} slides, {sum((output / (s['id'] + '.webp')).stat().st_size for s in manifest):,} image bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Directory containing the original nine PNGs")
    build(parser.parse_args().source)
