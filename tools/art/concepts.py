"""Character concept art for review: GPT image generation through the Codex CLI (models named gpt-codex…, using the
signed-in ChatGPT account), or Venice (GPT Image, Seedream, Flux and others).

    python3 tools/art/concepts.py artifacts/private-authoring/concepts/corujas/sheet.json

The sheet holds a shared style, then per character a brief and the models to render it with. Each image is saved beside
the sheet as <character>-<model>.png with its prompt, model and sha256 in record.json, and index.html lays them out to
review. An image already on disk is not made again. Concept art is a source reference: it stays out of the game build.
The key is VENICE_API_KEY from the environment, this repo's .env or the character repo's .env; it is never printed.
"""

import base64
import datetime
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def key():
    if os.environ.get("VENICE_API_KEY"):
        return os.environ["VENICE_API_KEY"]
    for env in (ROOT / ".env", ROOT.parents[1] / "gamedev/DegenQuest-characters/.env"):
        found = env.exists() and re.search(r"^VENICE_API_KEY=(.*)$", env.read_text(), re.M)
        if found:
            return found.group(1).strip()
    sys.exit("No VENICE_API_KEY")


def codex(folder, name, prompt, negative):
    """One image from Codex's image generation tool, saved by Codex into the sheet's folder."""
    ask = (f"Use your image generation tool to create exactly one image, portrait orientation (1024x1536), from this description, "
           f"then save it in the current directory as {name} and reply only with the file name. Avoid: {negative}. Description: {prompt}")
    subprocess.run(["codex", "exec", "--skip-git-repo-check", "-s", "workspace-write", "-C", str(folder), ask], check=True, capture_output=True, timeout=900)
    if not (folder / name).exists():
        raise RuntimeError("Codex saved no image")
    return (folder / name).read_bytes()


def render(model, prompt, negative):
    body = {"model": model, "prompt": prompt, "negative_prompt": negative, "width": 768, "height": 1024, "format": "png", "safe_mode": False, "hide_watermark": True}
    request = urllib.request.Request("https://api.venice.ai/api/v1/image/generate", json.dumps(body).encode(),
                                     {"Authorization": "Bearer " + key(), "Content-Type": "application/json", "User-Agent": "rio-concepts/1"})
    try:
        with urllib.request.urlopen(request, timeout=300) as reply:
            return base64.b64decode(json.load(reply)["images"][0])
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"{model}: HTTP {error.code} {error.read()[:300].decode(errors='replace')}")


def main(sheet_path):
    sheet, folder = json.loads(sheet_path.read_text(encoding="utf-8")), sheet_path.parent
    record_path = folder / "record.json"
    record = json.loads(record_path.read_text(encoding="utf-8")) if record_path.exists() else {}
    jobs = []
    for who, part in sheet["characters"].items():
        prompt = f"{sheet['style']} {part['brief']}"
        for model in part["models"]:
            name = f"{who}-{model}.png"
            if not (folder / name).exists():
                jobs.append((name, model, prompt))

    def one(job):
        name, model, prompt = job
        try:
            image = codex(folder, name, prompt, sheet["negative"]) if model.startswith("gpt-codex") else render(model, prompt, sheet["negative"])
        except Exception as error:  # one failed render should not stop the sheet
            return name, None, str(error)
        (folder / name).write_bytes(image)
        return name, {"model": model, "prompt": prompt, "negative": sheet["negative"], "sha256": hashlib.sha256(image).hexdigest(),
                      "date": datetime.date.today().isoformat(), "service": "OpenAI image generation via Codex CLI" if model.startswith("gpt-codex") else "venice.ai"}, None

    with ThreadPoolExecutor(4) as pool:
        for name, entry, error in pool.map(one, jobs):
            if entry:
                record[name] = entry
                print("made", name)
            else:
                print("FAILED", name, error)
    record_path.write_text(json.dumps(record, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    page = ["<!doctype html><meta charset=utf-8><title>Os Corujas · concepts</title><style>body{font:15px system-ui;background:#111;color:#ddd;margin:2em}"
            "h2{margin:1.6em 0 .2em;color:#f2c230}p{max-width:1100px;color:#99a}.row{display:flex;gap:12px;flex-wrap:wrap}"
            "figure{margin:0}img{height:560px;border-radius:6px;cursor:zoom-in}figcaption{font:13px monospace;color:#8a94a3}</style>",
            f"<h1>{html.escape(sheet['title'])}</h1><p>Tell Claude the ones you want by their caption, for example <b>tome-A · gpt-image-2-6-flare</b>.</p>"]
    for who, part in sheet["characters"].items():
        page.append(f"<h2>{html.escape(who)} · {html.escape(part['idea'])}</h2><p>{html.escape(part['brief'])}</p><div class=row>")
        for model in part["models"]:
            name = f"{who}-{model}.png"
            if (folder / name).exists():
                page.append(f"<figure><a href='{name}' target=_blank><img src='{name}'></a><figcaption>{who} · {model}</figcaption></figure>")
        page.append("</div>")
    (folder / "index.html").write_text("\n".join(page), encoding="utf-8")
    print(folder / "index.html")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
