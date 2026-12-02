"""Pack the solved story faces (faces.py) for the game. No network.

    make story-faces
    python3 tools/voice/pack_faces.py --check

public/sound/story/faces.u8 holds each line's frames back to back: per frame, one unsigned byte (weight × 255) for each
of the six mouth channels bindFace reads (src/dialogue/player.ts). faces.json is {"fps", "channels", "lines"}, a line
being [byte offset, frame count], which is what sampleFace reads.

A line is packed only when its solve was made from the master story.py bundles, starts at 0 s, runs at 30 fps and is as
long as its audio. Any other line is printed and left out, and its face stays still. --check reads the two packed files back against the solves.
"""
import hashlib
import json
import sys

import story

FACES, BYTES, INDEX = story.VOICES / "story-faces", story.PUBLIC / "faces.u8", story.PUBLIC / "faces.json"
FPS, CHANNELS = 30, ["jawOpen", "mouthClose", "mouthFunnel", "mouthPucker", "mouthStretchLeft", "mouthStretchRight"]


def byte(weight):
    return max(0, min(255, round(weight * 255)))


def solves():
    """Every line spoken on screen: (line id, its solve, or the reason it has none to pack)."""
    sheet, record = json.loads(story.SHEET.read_text(encoding="utf-8")), json.loads((story.TAKES / "record.json").read_text(encoding="utf-8"))
    for act in sheet["acts"]:
        for scene in json.loads((story.ROOT / f"src/story/acts/act-{act}.json").read_text(encoding="utf-8"))["scenes"]:
            for row in scene["rows"]:
                if row.get("kind") != "line" or row.get("channel") in story.HEARD:
                    continue
                path = FACES / f"{row['id']}.json"
                if row["id"] not in record or not path.exists():
                    yield row["id"], "not solved"
                    continue
                face = json.loads(path.read_text(encoding="utf-8"))
                master = story.TAKES / record[row["id"]]["master"]
                frames = face["frame_count"]
                if face["master"] != hashlib.sha256(master.read_bytes()).hexdigest():
                    yield row["id"], "solved from another master"
                elif face["fps"] != FPS or face["times"][0] != 0 or len(face["weights"]) != frames or abs(frames - face["audio"]["duration_s"] * FPS) > 1:
                    yield row["id"], "timing does not match its audio"
                else:
                    yield row["id"], face


def check():
    index, packed = json.loads(INDEX.read_text(encoding="utf-8")), BYTES.read_bytes()
    faces = {line: face for line, face in solves() if not isinstance(face, str)}
    assert index["fps"] == FPS and index["channels"] == CHANNELS and set(index["lines"]) == set(faces), "faces.json does not list the solved lines"
    assert len(packed) == sum(frames for _, frames in index["lines"].values()) * len(CHANNELS), "faces.u8 length"
    for line, (offset, frames) in index["lines"].items():
        jaw = [row[faces[line]["channels"].index("jawOpen")] for row in faces[line]["weights"]]
        stored = packed[offset:offset + frames * len(CHANNELS):len(CHANNELS)]
        assert frames == faces[line]["frame_count"], f"{line}: frame count"
        assert stored[0] == byte(jaw[0]) and max(stored) == byte(max(jaw)), f"{line}: jawOpen"
    print(f"{len(faces)} lines agree with their solves")


def main():
    if sys.argv[1:] == ["--check"]:
        return check()
    packed, lines = bytearray(), {}
    for line, face in solves():
        if isinstance(face, str):
            print("left out", line, face)
            continue
        columns = [face["channels"].index(name) for name in CHANNELS]
        lines[line] = [len(packed), face["frame_count"]]
        packed.extend(byte(row[c]) for row in face["weights"] for c in columns)
    BYTES.write_bytes(packed)
    INDEX.write_text(json.dumps({"fps": FPS, "channels": CHANNELS, "lines": lines}, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(lines)} lines, {len(packed) // len(CHANNELS)} frames, {len(packed)} bytes in faces.u8, {INDEX.stat().st_size} in faces.json")


if __name__ == "__main__":
    main()
