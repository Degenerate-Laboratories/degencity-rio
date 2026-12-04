"""Frame receipts for visual review. Run make check-ending-likeness [OUT=...]."""
import json
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

FILM = Path("public/film")
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
font = ImageFont.load_default(size=16)
clips = sorted((FILM / "cutscenes").glob("pool-*.mp4"))
clips += sorted((FILM / "endings/clips").glob("police-*.mp4"))
clips += [FILM / "endings/clips/deadline-memory.mp4"]
clips += [FILM / "cutscenes" / (name + ".mp4") for name in ("dopa-plant", "raid-gate", "raid-yard")]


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
    width = 320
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
    print(f"{path.stem}   {len(frames)} samples   {seconds:.2f} s")


if sys.argv[2:]:
    clips = [Path(arg) for arg in sys.argv[2:]]
for clip in clips:
    sheet(clip)
