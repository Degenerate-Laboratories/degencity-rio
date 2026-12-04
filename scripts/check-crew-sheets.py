"""Check the private Meshy candidate sheets against their generation records."""

import argparse
import hashlib
import json
from collections import defaultdict
from datetime import datetime
from html import escape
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


def render_review(sheets):
    groups = defaultdict(list)
    for sheet in sheets:
        group = "bastos" if sheet["id"].startswith("bastos-") else sheet["id"]
        groups[group].append(sheet)

    navigation = []
    sections = []
    for group, rows in groups.items():
        name = escape(rows[0]["character"])
        role = "Police chief" if group == "bastos" else escape(rows[0]["role"])
        navigation.append(f'<a href="#{group}">{name}</a>')
        options = []
        for letter in sorted({row["candidate"] for row in rows}):
            pair = [row for row in rows if row["candidate"] == letter]
            figures = []
            for row in pair:
                title = escape(row["title"])
                file = escape(row["file"])
                alt = f"{name}, candidate {letter}, {title}, full-body front T-pose"
                caption = f'<figcaption>{escape(row["role"])} · {title}</figcaption>' if len(pair) > 1 else ""
                figures.append(
                    f'<figure><a href="{file}" target="_blank" rel="noopener" data-sha256="{row["sha256"]}">'
                    f'<img src="{file}" width="{row["width"]}" height="{row["height"]}" alt="{alt}"></a>'
                    f'{caption}</figure>'
                )
            label = f"Candidate {letter}"
            if len(pair) == 1:
                label += " · " + escape(pair[0]["title"])
            # Changed artwork invalidates the saved choice, including either half of a uniform pair.
            value = "-".join(row["sha256"] for row in pair)
            options.append(
                '<article>' + "".join(figures) +
                f'<label><input type="radio" name="{group}" value="{value}" data-letter="{letter}">{label}</label></article>'
            )
        sections.append(
            f'<section id="{group}" aria-labelledby="title-{group}"><div class="role">{role}</div>'
            f'<h2 id="title-{group}">{name}</h2><p>{escape(rows[0]["brief"])}</p>'
            f'<div class="choices" role="radiogroup" aria-labelledby="title-{group}">{"".join(options)}</div></section>'
        )
    template = Path(__file__).with_name("crew-review.html").read_text(encoding="utf-8")
    return template.replace("{{NAV}}", "\n".join(navigation)).replace("{{CAST}}", "\n".join(sections))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--write-review", action="store_true", help="Rebuild the offline review page")
    args = parser.parse_args()
    sheets = json.loads((args.root / "crew-sources.json").read_text(encoding="utf-8"))["images"]
    check_collection(args.root, sheets)
    expected = render_review(sheets)
    page = args.root / "crew-review.html"
    if args.write_review:
        page.write_text(expected, encoding="utf-8")
    if not page.is_file() or expected != page.read_text(encoding="utf-8"):
        raise ValueError("Review page is missing or stale. Run make crew-review.")
    print(f"Verified the offline review page and {len(sheets)} PNG links.")
    print(f"Verified {len(sheets)} PNGs, generation records and both Bastos wardrobes.")


if __name__ == "__main__":
    main()
