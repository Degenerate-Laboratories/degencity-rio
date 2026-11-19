#!/usr/bin/env python3
"""Compile a reviewed chapter of PCM masters, Claire curves and timed captions."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
import wave


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def identifier(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}", value):
        raise ValueError(f"Invalid chapter or line ID: {value!r}")
    return value


def number(value):
    return type(value) in (float, int) and math.isfinite(value)


def compile_line(line, root, stage, frame_bytes):
    line_id = identifier(line["id"])
    wav = root / line["audio"]
    face = read_json(root / line["face"])
    captions = read_json(root / line["captions"])
    if not isinstance(line["speaker"], str) or not line["speaker"].strip():
        raise ValueError("Each line needs a speaker ID")
    source_hash = digest(wav.read_bytes())
    if face["audio"]["sha256"] != source_hash:
        raise ValueError(f"{line_id}: face curves reference a different recording")
    with wave.open(str(wav), "rb") as stream:
        duration = stream.getnframes() / stream.getframerate()
        if stream.getnchannels() != 1 or not 0 < duration <= 300:
            raise ValueError(f"{line_id}: expected a mono WAV, up to five minutes")
    fps, frames = face["fps"], face["weights"]
    names, times = face["channels"], face["times"]
    if (not number(fps) or not 0 < fps <= 120 or not 1 <= len(names) <= 128
            or not all(isinstance(n, str) and n for n in names) or len(set(names)) != len(names)
            or len(frames) != face["frame_count"] or len(times) != len(frames) or not frames):
        raise ValueError(f"{line_id}: invalid channel or timeline dimensions")
    if (abs(face["audio"]["duration_s"] - duration) > .1
            or abs(duration - len(frames)/fps) > max(.1, 2/fps)):
        raise ValueError(f"{line_id}: face and audio duration differ")
    for i, row in enumerate(frames):
        if not number(times[i]) or abs(times[i] - i/fps) > .0001:
            raise ValueError(f"{line_id}: irregular face clock at frame {i}")
        if len(row) != len(names) or any(not number(v) or v < 0 or v > 1 for v in row):
            raise ValueError(f"{line_id}: invalid blendshape weights at frame {i}")
    previous_end = 0
    if not isinstance(captions,list) or not captions:
        raise ValueError(f"{line_id}: expected approved captions")
    for cue in captions:
        start, end = cue["start"], cue["end"]
        if (not number(start) or not number(end) or not previous_end <= start < end <= duration+.005
                or not isinstance(cue["text"], str) or not cue["text"].strip()):
            raise ValueError(f"{line_id}: invalid or overlapping caption cues")
        previous_end = end
    unsupported = set(face.get("unsupported_channels", []))
    active = [i for i, name in enumerate(names) if name not in unsupported and any(round(row[i]*255) for row in frames)]
    offset = len(frame_bytes)
    frame_bytes.extend(round(row[i]*255) for row in frames for i in active)
    temp_audio = stage / (line_id + ".encoding.ogg")
    subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-i",str(wav),"-map_metadata","-1","-vn",
                    "-c:a","libopus","-ac","1","-ar","48000","-application","voip","-b:a","48k",
                    "-fflags","+bitexact","-flags:a","+bitexact",str(temp_audio)],check=True)
    filename = digest(temp_audio.read_bytes()) + ".ogg"
    temp_audio.replace(stage / filename)
    return {
        "id": line_id, "speaker": line["speaker"], "audio": filename, "sourceSha256": source_hash,
        "duration": duration, "fps": fps, "frameCount": len(frames), "offset": offset,
        "channels": [names[i] for i in active],
        "captions": [{k: cue[k] for k in ("start","end","text")} for cue in captions],
    }


def pack(source, out):
    source, out = Path(source).resolve(), Path(out).resolve()
    spec = read_json(source)
    chapter_id = identifier(spec["id"])
    lines = spec["lines"]
    if not isinstance(lines,list) or not lines or len({identifier(line["id"]) for line in lines}) != len(lines):
        raise ValueError("A chapter must contain distinct line IDs")
    if source == out / "chapter.json":
        raise ValueError("Source manifest and packed manifest require separate paths")
    out.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory(prefix=".pack-", dir=out) as work:
        stage, frame_bytes = Path(work), bytearray()
        packed = [compile_line(line,source.parent,stage,frame_bytes) for line in lines]
        face_file = digest(frame_bytes) + ".u8"
        (stage / face_file).write_bytes(frame_bytes)
        manifest = {"schema":1,"id":chapter_id,"faces":face_file,"lines":packed}
        manifest_path = stage / "chapter.json"
        manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
        for file in stage.iterdir():
            if file != manifest_path:
                os.replace(file,out/file.name)
        os.replace(manifest_path,out/"chapter.json")
    return manifest


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("chapter",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    result=pack(args.chapter,args.output)
    print(f"{result['id']} — {len(result['lines'])} lines → {args.output/'chapter.json'}")
