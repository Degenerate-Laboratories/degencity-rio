"""Stage the original clothed Davi/Lia cast handoff for both combat drills.

Usage: python3 tools/combat/stage-actors.py /path/to/cast-v01
Only reads the authoring handoff; no API calls or model generation.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "src/gyms/combat/assets/models"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_glb(path):
    raw = path.read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    return json.loads(raw[20:20 + size]), raw[20 + size:]


def write_glb(path, scene, chunks):
    encoded = json.dumps(scene, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 20 + len(encoded) + len(chunks),
                                 len(encoded), 0x4E4F534A) + encoded + chunks)


def stage(source):
    manifest = json.loads((source / "manifest.json").read_text())
    receipt = {"revision": "cast-v01", "date": "2026-11-25",
               "permission": "Owner requested Davi and Lia replace the prior combat bodies.",
               "tools": ["glTF Transform 4.2.1 resize, webp and meshopt"], "actors": {}}
    with tempfile.TemporaryDirectory(prefix="rio-cast-") as temp:
        temp = Path(temp)
        for actor in ("davi", "lia"):
            original = source / actor / "actor.vrm"
            expected = manifest["files"][actor + "/actor.vrm"]["sha256"]
            if digest(original) != expected:
                raise ValueError("Cast handoff hash mismatch: " + actor)
            scene, chunks = read_glb(original)
            humanoid = scene["extensions"]["VRMC_vrm"]["humanoid"]["humanBones"]
            roles = {role: scene["nodes"][value["node"]]["name"] for role, value in humanoid.items()}
            extras = {"castId": actor, "humanoid": roles, "clothed": True}
            scene.pop("extensions", None)
            for key in ("extensionsUsed", "extensionsRequired"):
                scene[key] = [ext for ext in scene.get(key, []) if not ext.startswith("VRMC")]
                if not scene[key]: scene.pop(key)
            scene["extras"] = extras
            scene["asset"] = {"version": "2.0", "generator": "DegenCity Rio cast-v01 combat export"}
            raw, sized, textured = [temp / (name + ".glb") for name in (actor, actor + "-sized", actor + "-textured")]
            write_glb(raw, scene, chunks)
            target = OUTPUT / (actor + ".glb")
            for args in [
                ["resize", str(raw), str(sized), "--width", "1024", "--height", "1024"],
                ["webp", str(sized), str(textured), "--quality", "85"],
                ["meshopt", str(textured), str(target)],
            ]:
                subprocess.run(["gltf-transform", *args], check=True)
            packed, chunks = read_glb(target)
            packed["extras"] = extras
            write_glb(target, packed, chunks)
            organs = source / actor / "organs.glb"
            if digest(organs) != manifest["files"][actor + "/organs.glb"]["sha256"]:
                raise ValueError("Interior handoff hash mismatch: " + actor)
            organ_target = OUTPUT / (actor + "-organs.glb")
            organ_target.write_bytes(organs.read_bytes())
            fit = json.loads((source / actor / "organ-fit.json").read_text())
            binding = OUTPUT / (actor + "-organs.json")
            binding.write_text(json.dumps({"parts": [{k: part[k] for k in
                ("id", "supportRole", "restPositionM", "collisionHalfExtentsM")} for part in fit["parts"]]}, indent=2) + "\n")
            receipt["actors"][actor] = {
                "sourceSha256": expected, "sourceOrganSha256": digest(organs),
                "outputs": {p.name: digest(p) for p in (target, organ_target, binding)},
                "humanoidRoles": len(roles), "triangles": manifest["actors"][actor]["triangles"],
                "rights": "Original ImageGen concepts and prepaid Meshy API output; original procedural interior art.",
                "rightsSource": "https://www.meshy.ai/terms-of-use#ownership-of-user-content-rights-granted-to-meshy",
            }
    (OUTPUT.parent / "actor-provenance.json").write_text(json.dumps(receipt, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cast_handoff", type=Path)
    stage(parser.parse_args().cast_handoff.resolve())
