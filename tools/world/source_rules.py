"""Shared OSM semantic exclusions for structures that need open-span geometry."""
from pathlib import Path
import json

def landmark_way_ids():
    source=Path(__file__).resolve().parents[2]/"src/world/data/arcos.json"
    # Outline, tram bridge axis, and all authored arch/pier members of the landmark.
    return {"154966398","59994150",*(part["id"] for part in json.loads(source.read_text())["parts"])}

LANDMARK_WAYS=landmark_way_ids()

def separate_structure(way_id,tags):
    return (str(way_id) in LANDMARK_WAYS
            or tags.get("historic")=="aqueduct"
            or tags.get("man_made")=="aqueduct"
            or tags.get("bridge")=="aqueduct"
            or tags.get("bridge:aqueduct") not in (None,"no","false","0"))
