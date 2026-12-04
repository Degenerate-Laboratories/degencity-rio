"""Frame receipts for visual review. ARGS='--references DIR [clip.mp4 ...]'
adds a first/middle/last comparison with DIR/<clip>-start.png and -end.png
for the three early campaign inserts.
"""
import argparse
import json
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFont, ImageOps

FILM = Path("public/film")
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("out", type=Path)
parser.add_argument("--references", type=Path)
parser.add_argument("clips", type=Path, nargs="*")
args = parser.parse_intermixed_args()
out = args.out
out.mkdir(parents=True, exist_ok=True)
font = ImageFont.load_default(size=16)
clips = sorted((FILM / "cutscenes").glob("pool-*.mp4"))
clips += sorted((FILM / "endings/clips").glob("police-*.mp4"))
clips += [FILM / "endings/clips/deadline-memory.mp4"]
early = ("p02", "p04", "dopa-plant")
clips += [FILM / "cutscenes" / (name + ".mp4") for name in (*early, "raid-gate", "raid-yard")]


def sheet(path):
    stream = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
        "stream=nb_frames,duration,width,height", "-of", "json", path
    ]))["streams"][0]
    count, seconds = int(stream["nb_frames"]), float(stream["duration"])
    frames = {0, count // 2, count - 1}
    frames.update(round(t * count / seconds) for t in range(1, int(seconds) + 1)
                  if round(t * count / seconds) < count)
    frames = sorted(frames)
    compare_early = args.references and path.stem in early
    width = 640 if compare_early else 320
    height = round(width * stream["height"] / stream["width"])
    rows = (len(frames) + 3) // 4
    image = Image.new("RGB", (width * 4, 28 + rows * (height + 24)), "#18202a")
    draw = ImageDraw.Draw(image)
    draw.text((6, 4), f"{path.stem}   {seconds:.2f} s   {count} frames", font=font)
    select = "+".join(f"eq(n\\,{n})" for n in frames)
    pixels = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", path, "-an", "-vf",
        f"select={select},scale={width}:{height}", "-fps_mode", "passthrough",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "-"
    ])
    stride = width * height * 3
    if len(pixels) != len(frames) * stride:
        raise ValueError(f"{path} did not decode every requested frame")
    for i, n in enumerate(frames):
        x, y = i % 4 * width, 28 + (i // 4) * (height + 24)
        frame = Image.frombytes("RGB", (width, height), pixels[i*stride:(i+1)*stride])
        image.paste(frame, (x, y))
        draw.text((x + 6, y + height + 2), f"{seconds*n/count:.2f} s   frame {n}", font=font)
    image.save(out / (path.stem + ".jpg"), quality=94)
    if compare_early:
        # The empty doorway in p04 is a framing reference as well as its last beat.
        samples = (0, count // 2, count - 1)
        compare = Image.new("RGB", (3 * width, 2 * (height + 24)), "#18202a")
        labels = ImageDraw.Draw(compare)
        for col, suffix in ((0, "start"), (2, "end")):
            with Image.open(args.references / f"{path.stem}-{suffix}.png") as ref:
                compare.paste(ImageOps.contain(ref.convert("RGB"), (width, height)), (col * width, 0))
            labels.text((col * width + 6, height + 2), f"In engine · {suffix}", font=font)
        for col, n in enumerate(samples):
            i = frames.index(n)
            x, y = i % 4 * width, 28 + (i // 4) * (height + 24)
            compare.paste(image.crop((x, y, x + width, y + height)), (col * width, height + 24))
            labels.text((col * width + 6, 2 * height + 26), f"{path.stem} · frame {n}", font=font)
        compare.save(out / (path.stem + "-likeness.jpg"), quality=95)
    print(f"{path.stem}   {len(frames)} samples   {seconds:.2f} s")


for clip in args.clips or clips:
    sheet(clip)
