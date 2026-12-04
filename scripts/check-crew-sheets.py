"""Check the private Meshy candidate sheets against their generation records."""

import argparse
import hashlib
import json
from collections import defaultdict
from datetime import datetime
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "artifacts/meshy-inputs"
SETS = (
    "seu-aurelio", "crew-motoboy", "crew-boteco", "crew-flanelinha",
    "luz", "sabia", "dona-bete", "bastos-dress", "bastos-field",
)


def check_sheet(root, sheet):
    relative = sheet["file"]
    if relative != f"{sheet['id']}/candidates/{sheet['candidate'].lower()}.png":
        raise ValueError(f"Unexpected candidate path: {relative}")
    path = root / relative
    if hashlib.sha256(path.read_bytes()).hexdigest() != sheet["sha256"]:
        raise ValueError(f"Digest mismatch: {relative}")
    with Image.open(path) as image:
        image.load()
        if image.format != "PNG" or image.size != (sheet["width"], sheet["height"]):
            raise ValueError(f"Unexpected PNG dimensions: {relative}")
        if image.width * 2 != image.height * 3:
            raise ValueError(f"Expected a 3:2 sheet: {relative}")
    if datetime.fromisoformat(sheet["date"]).utcoffset() is None:
        raise ValueError(f"Missing generation timezone: {relative}")
    settings = sheet["settings"]
    if (not all(sheet[key] for key in ("prompt", "tool", "model", "revision", "permission"))
            or not isinstance(sheet["seed"], int) or not isinstance(settings["negative_prompt"], str)
            or settings["num_inference_steps"] <= 0 or settings["true_cfg_scale"] <= 0
            or settings["output_format"] != "png"):
        raise ValueError(f"Incomplete generation record: {relative}")


def check_collection(root, sheets):
    by_set = defaultdict(dict)
    digests = set()
    for sheet in sheets:
        key, candidate = sheet["id"], sheet["candidate"]
        if key not in SETS or candidate not in ("A", "B", "C"):
            raise ValueError(f"Unexpected candidate: {key} {candidate}")
        check_sheet(root, sheet)
        if candidate in by_set[key] or sheet["sha256"] in digests:
            raise ValueError(f"Repeated candidate or image: {key} {candidate}")
        by_set[key][candidate] = sheet
        digests.add(sheet["sha256"])

    for key in SETS:
        if set(by_set[key]) not in ({"A", "B"}, {"A", "B", "C"}):
            raise ValueError(f"Expected two or three candidates for {key}")
        listed = {root / sheet["file"] for sheet in by_set[key].values()}
        if listed != set((root / key / "candidates").glob("*.png")):
            raise ValueError(f"Unlisted candidate PNG in {key}")
    if by_set["bastos-field"].keys() != by_set["bastos-dress"].keys():
        raise ValueError("Bastos wardrobe pairs are incomplete")
    for candidate, field in by_set["bastos-field"].items():
        dress = by_set["bastos-dress"][candidate]
        if field["imageInputs"] != [{"file": dress["file"], "sha256": dress["sha256"]}]:
            raise ValueError(f"Unmatched dress reference for Bastos {candidate}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    sheets = json.loads((args.root / "crew-sources.json").read_text(encoding="utf-8"))["images"]
    check_collection(args.root, sheets)
    print(f"Verified {len(sheets)} PNGs, generation records and both Bastos wardrobes.")


if __name__ == "__main__":
    main()
