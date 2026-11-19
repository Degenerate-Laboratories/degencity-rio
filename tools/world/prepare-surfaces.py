"""Rebuild compact offline PBR maps from reviewed CC0 Poly Haven inputs (Pillow)."""
import argparse
import concurrent.futures
import hashlib
import io
import json
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("surface-sources.json")
OUT = ROOT / "src/world/assets/surfaces"
SURFACES = ["coast_sand_01", "damp_beach_sand", "teak_veneer", "terrazzo_tiles", "granite_tile_02",
            "plaster_stone_wall_02", "worn_corrugated_iron", "leafy_grass"]
CHANNELS = {"Diffuse": ("color", 1024, 83), "nor_gl": ("normal", 768, 89), "arm": ("orm", 512, 83)}


def request(url):
    req = Request(url, headers={"User-Agent": "DegenCityRio offline material authoring"})
    with urlopen(req, timeout=60) as response:
        return response.read()


def describe(asset):
    files = json.loads(request(f"https://api.polyhaven.com/files/{asset}"))
    info = json.loads(request(f"https://api.polyhaven.com/info/{asset}"))
    return {"id": asset, "source": f"https://polyhaven.com/a/{asset}", "authors": list(info["authors"]),
            "licence": "CC0-1.0", "sizeMillimetres": info["dimensions"],
            "channels": {channel: files[channel]["1k"]["jpg"] for channel in CHANNELS}}


def convert(asset, channel, cache):
    file = asset["channels"][channel]
    name, size, quality = CHANNELS[channel]
    source = cache / file["url"].rsplit("/", 1)[1]
    payload = source.read_bytes() if source.is_file() else request(file["url"])
    if hashlib.md5(payload).hexdigest() != file["md5"]:
        raise ValueError(f"Source changed for {source.name}")
    source.write_bytes(payload)
    image = Image.open(io.BytesIO(payload)).convert("RGB")
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    output = OUT / f"{asset['id']}-{name}.webp"
    image.save(output, method=6, quality=quality)
    print(output.name, output.stat().st_size)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--refresh-manifest", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    if args.refresh_manifest:
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            entries = list(pool.map(describe, SURFACES))
        MANIFEST.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n")
    sources = json.loads(MANIFEST.read_text())
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        jobs = [pool.submit(convert, asset, channel, args.cache) for asset in sources for channel in CHANNELS]
        for job in jobs:
            job.result()
