"""Render voice auditions for the cast on the Pioneer speech service and build a page to approve them from.

For every candidate voice: design it from a text description, speak a long anchor passage with it, then
mint the voice the game will use from that anchor recording. Every later line is cloned from the anchor,
so the anchor WAV is the voice. Each clip is measured (pitch, drift from the anchor) and transcribed back.

    python3 tools/voice/audition.py render artifacts/private-authoring/voices/spec.json
    python3 tools/voice/audition.py slang  artifacts/private-authoring/voices/spec.json --voice leo/A
    python3 tools/voice/audition.py page   artifacts/private-authoring/voices
    python3 tools/voice/audition.py self-test

The credential is PIONEERS_API_KEY, or the wallet token the Pioneer CLI keeps in ~/.pioneer/alpha-jwt.json.
Only synthetic, described voices belong here. Do not mint a voice from a recording of a real person.
"""

import argparse
import base64
import datetime
import difflib
import fcntl
import hashlib
import html
import http.client
import json
import os
import re
import threading
import time
import unicodedata
import urllib.error
import urllib.request
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

BASE = os.environ.get("PIONEERS_BASE_URL", "https://alpha.pioneers.dev")
ATTEMPTS = 3  # renders tried per clip before keeping the best one
PITCH_SLACK = 0.12  # a design or anchor may sit this far outside the sheet's pitch band
DESIGNS = 10  # a description is followed loosely, so a voice is designed until its pitch fits the sheet
LINE_RAISE, LINE_DROP = 0.45, 0.30  # how far a line's median pitch may sit above or below its anchor's
RECIPE = 3  # raise to re-render every line after changing how lines are made
MIN_MATCH = 0.70  # share of script words the transcriber must hear, slang excluded; extra speech counts against a take
MAX_DRIFT = 7.8  # a line further than this from its anchor is flagged; about one in six other cast voices still falls inside it

_gate = threading.Lock()
_next_call = [0.0]


def _token():
    key = os.environ.get("PIONEERS_API_KEY")
    if key:
        return key
    return json.loads((Path.home() / ".pioneer/alpha-jwt.json").read_text())["token"]


def _send(request, timeout=240):
    # One request a second across all threads keeps under the service's 60 a minute.
    for attempt in range(6):
        with _gate:
            wait = _next_call[0] - time.monotonic()
            _next_call[0] = max(time.monotonic(), _next_call[0]) + 1.0
        if wait > 0:
            time.sleep(wait)
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            detail = error.read()[:300].decode("utf-8", "replace")
            if error.code in (429, 500, 502, 503, 504) and attempt < 5:
                time.sleep(float(error.headers.get("Retry-After") or 4 * (attempt + 1)))
                continue
            raise RuntimeError(f"{request.full_url} answered {error.code}: {detail}") from None
        except (OSError, http.client.HTTPException):
            if attempt == 5:
                raise
            time.sleep(4 * (attempt + 1))


def post(path, body):
    return _send(urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={
        "Authorization": "Bearer " + _token(), "content-type": "application/json", "user-agent": "voice-audition/1"}))


def transcribe(wav_path):
    boundary = "audition" + hashlib.sha256(wav_path.name.encode()).hexdigest()[:16]
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"clip.wav\"\r\n"
            "Content-Type: audio/wav\r\n\r\n").encode() + wav_path.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    answer = _send(urllib.request.Request(BASE + "/api/v1/stt", data=body, headers={
        "Authorization": "Bearer " + _token(), "content-type": f"multipart/form-data; boundary={boundary}",
        "user-agent": "voice-audition/1"}))
    return json.loads(answer).get("text", "")


# --- measuring a clip -------------------------------------------------------------------------------

def _samples(path):
    with wave.open(str(path)) as clip:
        if clip.getsampwidth() != 2 or clip.getnchannels() != 1:
            raise ValueError(f"{path} is not 16-bit mono")
        return np.frombuffer(clip.readframes(clip.getnframes()), dtype="<i2").astype(np.float64) / 32768, clip.getframerate()


def measure_samples(x, rate):
    """Median pitch of the voiced frames and a cepstral fingerprint (mean and spread) of the same frames."""
    step = max(1, rate // 16000)
    x = x[: len(x) // step * step].reshape(-1, step).mean(1)
    rate //= step
    size, hop = rate * 40 // 1000, rate // 100
    if len(x) < size * 4:
        return {"seconds": round(len(x) / rate, 2), "pitch": 0.0, "peak": 0.0, "print": [0.0] * 38}
    index = np.arange(size)[None, :] + hop * np.arange(1 + (len(x) - size) // hop)[:, None]
    frames = x[index] * np.hanning(size)
    energy = (frames ** 2).sum(1)
    power = np.abs(np.fft.rfft(frames, 1024)) ** 2
    auto = np.fft.irfft(power, 1024)[:, :size]
    low, high = rate // 420, rate // 60
    # The Hann window alone weakens long lags, which reads low voices high and drops very low ones. Undo half of it for
    # the pick (all of it makes every multiple of the period tie) and all of it for the voiced test.
    taper = np.fft.irfft(np.abs(np.fft.rfft(np.hanning(size), 1024)) ** 2, 1024)[:size]
    taper /= taper[0]
    rows = np.arange(len(auto))
    lag = (auto / taper ** 0.5)[:, low:high].argmax(1) + low
    strength = auto[rows, lag] / np.maximum(auto[:, 0], 1e-12) / taper[lag]
    # A voice above the search range shows up at twice its period; the half lag is then about as strong.
    half = lag // 2
    octave = (lag < 2 * low) & (np.maximum(auto[rows, half], auto[rows, half + lag % 2]) > 0.85 * auto[rows, lag])
    period = np.where(octave, lag / 2, lag)
    voiced = (energy > 0.05 * np.percentile(energy, 95)) & (strength > 0.45)
    if voiced.sum() < 8:
        return {"seconds": round(len(x) / rate, 2), "pitch": 0.0, "peak": round(float(np.abs(x).max()), 3), "print": [0.0] * 38}
    mel = lambda hz: 2595 * np.log10(1 + hz / 700)
    edges = np.floor(1025 * (700 * (10 ** (np.linspace(mel(60), mel(7600), 42) / 2595) - 1)) / rate).astype(int)
    bank = np.zeros((40, 513))
    for band in range(40):
        a, b, c = edges[band], edges[band + 1], edges[band + 2]
        bank[band, a:b] = (np.arange(a, b) - a) / max(b - a, 1)
        bank[band, b:c] = (c - np.arange(b, c)) / max(c - b, 1)
    cosines = np.cos(np.pi / 40 * (np.arange(40)[None, :] + 0.5) * np.arange(1, 20)[:, None])
    # Take the spectral envelope, not the harmonics: a 29-bin (453 Hz) peak hold always spans a harmonic, so a high
    # voice raising its pitch does not move the fingerprint.
    envelope = np.lib.stride_tricks.sliding_window_view(np.pad(power, ((0, 0), (14, 14)), "edge"), 29, axis=1).max(2)
    cepstrum = (np.log(envelope @ bank.T + 1e-10) @ cosines.T)[voiced]
    return {
        "seconds": round(len(x) / rate, 2),
        "pitch": round(float(np.median(rate / period[voiced])), 1),
        "peak": round(float(np.abs(x).max()), 3),
        "print": [round(float(v), 4) for v in np.concatenate([cepstrum.mean(0), cepstrum.std(0)])],
    }


def measure(path):
    return measure_samples(*_samples(path))


def drift(a, b):
    """Distance between two cepstral fingerprints. Measured on this service's cast: a line against its own anchor has a
    median of 4 (95th percentile 7.4), another character against that anchor a median of 10.5. The two overlap, so this
    catches a voice that has broken away. It does not prove two clips are the same speaker."""
    return round(float(np.sqrt(((np.array(a["print"][:19]) - np.array(b["print"][:19])) ** 2).mean())), 2)


def words(text):
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    return re.findall(r"[a-z0-9']+", plain)


NUMBERS = set("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen "
              "eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand".split())


def heard(script, transcript, skip=()):
    """Share of the script's words the transcriber returned in order. `skip` holds slang it cannot be expected to spell.
    Numbers are left out on both sides because the transcriber writes them as digits. Words beyond the script's length
    count against the take, so a voice that repeats itself or keeps talking fails."""
    full = [w for w in words(script) if w not in NUMBERS and not w.isdigit()]
    want = [w for w in full if w not in skip]
    if not want:
        return 1.0
    got = [w for w in words(transcript) if w not in NUMBERS and not w.isdigit()]
    matched = sum(block.size for block in difflib.SequenceMatcher(None, want, got, autojunk=False).get_matching_blocks())
    return round(matched / (len(want) + max(0, len(got) - len(full))), 2)


# --- rendering --------------------------------------------------------------------------------------

def _within(pitch, low, high, slack):
    return pitch > 0 and low * (1 - slack) <= pitch <= high * (1 + slack)


def _best(tries, ok, score):
    """First try that passes, else the best-scoring one. `tries` yields dicts lazily, so passing early saves renders."""
    kept = []
    for attempt in tries:
        kept.append(attempt)
        if ok(attempt):
            break
    choice = next((a for a in kept if ok(a)), None) or max(kept, key=score)
    choice["attempts"] = len(kept)
    choice["passed"] = ok(choice)
    for other in kept:
        if other is not choice:
            other["path"].unlink(missing_ok=True)
    return choice


LEXICON = {}  # script spelling -> spelling sent to the voice, shared by every speaker so a word is always said one way


def _bounded(pattern):
    return r"(?<![^\W\d_])(?:" + pattern + r")(?![^\W\d_])"


def spoken(text):
    entries = sorted(((unicodedata.normalize("NFC", w), said) for w, said in LEXICON.items()), key=lambda item: -len(item[0]))
    text = unicodedata.normalize("NFC", text)
    if not entries:
        return text
    pattern = _bounded("|".join("(" + re.escape(written) + ")" for written, _ in entries))
    return re.sub(pattern, lambda found: entries[found.lastindex - 1][1], text, flags=re.I)


def joined(say):
    """A respelling the voice reads as one word. Capitals and hyphens make it spell out letters."""
    return say.lower().replace("-", "")


def _speak(path, text, voice_id, control=None):
    body = {"text": spoken(text), "voice_id": voice_id}
    if control:
        body["control"] = control
    path.write_bytes(post("/api/v1/tts", body))
    return path


def _digest(*parts):
    return hashlib.sha256(json.dumps(parts, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]


def _in_voice(clip, anchor):
    return clip["pitch"] > 0 and -LINE_DROP <= clip["pitch"] / max(anchor["pitch"], 1) - 1 <= LINE_RAISE and clip["drift"] <= MAX_DRIFT


def _read(path):
    """A record, or nothing if it is missing or was cut short by a kill or a full disk."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _write(path, record):
    scratch = path.with_suffix(".json.tmp")
    scratch.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    scratch.replace(path)


def _tidy(clip):
    return {k: (v.name if isinstance(v, Path) else v) for k, v in clip.items() if k != "print"}


def render_candidate(sheet, candidate, folder, slang):
    """Design and lock one voice, then speak its lines. Clips on disk are measured and judged again on every run, and
    a voice or line that still passes is kept. The record is saved after the voice and after each line, so a run that
    stops halfway leaves a record that matches the clips."""
    folder.mkdir(parents=True, exist_ok=True)
    record_path = folder / "candidate.json"
    old = _read(record_path)
    low, high = sheet["pitchHz"]
    voice_stamp = _digest(candidate["description"], spoken(sheet["anchor"]), sheet["pitchHz"])

    def centre(a):
        return -abs(a["pitch"] - (low + high) / 2)

    def voice_ok(a):
        return _within(a["pitch"], low, high, PITCH_SLACK) and a.get("heard", 1.0) >= MIN_MATCH

    design = anchor = locked = None
    if (old.get("description") == candidate["description"] and old.get("voice_stamp", voice_stamp) == voice_stamp
            and (folder / "design.wav").exists() and (folder / "anchor.wav").exists()):
        design = {**old["design"], **measure(folder / "design.wav")}
        anchor = {**old["anchor"], **measure(folder / "anchor.wav"), "text": sheet["anchor"],
                  "heard": heard(sheet["anchor"], old["anchor"].get("said", ""), slang)}
        design["passed"], anchor["passed"] = voice_ok(design), voice_ok(anchor)
        locked = old["voice_id"]
    keep_voice = bool(design) and design["passed"] and anchor["passed"]

    if not keep_voice:
        record_path.unlink(missing_ok=True)  # the clips are about to change

        def designs():
            for n in range(DESIGNS):
                minted = json.loads(post("/api/v1/voice", {"voice_description": candidate["description"]}))
                path = folder / f"design-{n}.wav"
                path.write_bytes(base64.b64decode(minted["reference_audio"]))
                yield {"path": path, "voice_id": minted["voice_id"], **measure(path)}

        design = _best(designs(), voice_ok, centre)
        design["path"] = design["path"].replace(folder / "design.wav")

        def anchors():
            for n in range(ATTEMPTS):
                path = _speak(folder / f"anchor-{n}.wav", sheet["anchor"], design["voice_id"])
                said = transcribe(path)
                yield {"path": path, "said": said, "heard": heard(sheet["anchor"], said, slang), **measure(path)}

        anchor = _best(anchors(), voice_ok, lambda a: a["heard"] + centre(a) / 100)
        anchor["path"] = anchor["path"].replace(folder / "anchor.wav")
        anchor["sha256"] = hashlib.sha256(anchor["path"].read_bytes()).hexdigest()
        anchor["text"] = sheet["anchor"]
        locked = json.loads(post("/api/v1/voice", {"reference_audio": base64.b64encode(anchor["path"].read_bytes()).decode()}))["voice_id"]

    lines = []

    def save():
        record = {
            "voice_stamp": voice_stamp, "key": candidate["key"], "idea": candidate["idea"], "description": candidate["description"],
            "voice_id": locked, "design": _tidy(design), "anchor": _tidy(anchor), "lines": [_tidy(line) for line in lines],
            "rendered": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "service": BASE,
        }
        _write(record_path, record)
        return record

    def line_ok(a):
        return _in_voice(a, anchor) and a["heard"] >= MIN_MATCH

    save()
    for number, line in enumerate(sheet["lines"], 1):
        stamp = _digest(spoken(line["text"]), line.get("control"), RECIPE)
        before = old["lines"][number - 1] if keep_voice and len(old.get("lines", [])) >= number else {}
        clip_path = folder / f"line{number}.wav"
        if before and clip_path.exists() and spoken(before.get("text", "")) == spoken(line["text"]) and before.get("control") == line.get("control"):
            clip = measure(clip_path)
            again = {**before, **clip, "drift": drift(clip, anchor), "heard": heard(line["text"], before.get("said", ""), slang), "why": line.get("why")}
            again["passed"] = line_ok(again)
            if again["passed"]:
                lines.append({**again, "stamp": stamp})
                save()
                continue
        # Loud directions push a cloned voice out of itself, so a line steps down until it is still the same person.
        calm = re.sub(r"!+", ".", line["text"])
        rungs = [("as directed", line["text"], line["control"])] if line.get("control") else []
        rungs.append(("direction dropped" if rungs else "as written", line["text"], None))
        if calm != line["text"]:
            rungs.append(("direction and exclamation marks dropped", calm, None))

        def takes(number=number, rungs=rungs):
            for rung, (label, text, control) in enumerate(rungs):
                for n in range(ATTEMPTS):
                    path = _speak(folder / f"line{number}-{rung}{n}.wav", text, locked, control)
                    said = transcribe(path)
                    clip = measure(path)
                    yield {"path": path, "take": label, "said": said, "heard": heard(text, said, slang), "drift": drift(clip, anchor), **clip}

        take = _best(takes(), line_ok, lambda a: a["heard"] - abs(a["pitch"] / max(anchor["pitch"], 1) - 1) - a["drift"] / 20)
        take["path"] = take["path"].replace(clip_path)
        lines.append({**line, **take, "stamp": stamp})
        save()
    return save()


def _lock(folder):
    """Two runs in one folder would overwrite each other's tries."""
    handle = open(folder / ".render.lock", "w")
    try:
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        raise SystemExit(f"Another audition run is working in {folder}. Wait for it to finish.") from None
    return handle


def slang_words(spec):
    entries = spec.get("glossary", []) + spec.get("names", [])
    return {w for term in entries for w in words(term["term"]) + words(joined(term.get("say", "")))}


def render(spec_path, only):
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    LEXICON.update(spec.get("lexicon", {}))
    out = spec_path.parent
    lock = _lock(out)  # held until this process exits
    slang = slang_words(spec)
    jobs = [(sheet, candidate) for sheet in spec["sheets"] for candidate in sheet["candidates"]
            if not only or sheet["id"] in only]
    failures = []

    def run(job):
        sheet, candidate = job
        try:
            record = render_candidate(sheet, candidate, out / sheet["id"] / candidate["key"], slang)
            flags = [name for name, clip in [("design", record["design"]), ("anchor", record["anchor"]),
                                             *[(f"line{i}", line) for i, line in enumerate(record["lines"], 1)]] if not clip["passed"]]
            print(f"{sheet['id']}/{candidate['key']}  anchor {record['anchor']['pitch']} Hz  {'check: ' + ', '.join(flags) if flags else 'ok'}", flush=True)
        except Exception as error:  # one failed voice must not lose the others
            failures.append(f"{sheet['id']}/{candidate['key']}: {error}")
            print(f"{sheet['id']}/{candidate['key']}  FAILED {error}", flush=True)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(run, jobs))
    page(out)
    if failures:
        raise SystemExit(f"{len(failures)} of {len(jobs)} candidates failed:\n" + "\n".join(failures))


def slang_test(spec_path, voice):
    """Each slang term and cast name in one sentence, spelled as the script has it and respelt, in one voice."""
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    out = spec_path.parent
    lock = _lock(out)
    voice_id = _read(out / voice / "candidate.json")["voice_id"]
    folder = out / "slang"
    folder.mkdir(exist_ok=True)

    def clip(text):  # named for what is sent, so another voice, respelling or row order never reuses a clip
        return hashlib.sha256(f"{voice_id}\n{text}".encode()).hexdigest()[:16] + ".wav"

    jobs = []
    for entry in spec.get("names", []) + spec["glossary"]:
        for term, say in zip(entry["term"].split(" / "), entry["say"].split(" / ")):
            if not re.search(_bounded(re.escape(term)), entry["example"], flags=re.I):
                print("no test sentence for:", term)
                continue
            respelt = re.sub(_bounded(re.escape(term)), lambda found, say=say: joined(say), entry["example"], flags=re.I)
            jobs.append({"term": term, "say": joined(say), "meaning": entry["meaning"], "example": entry["example"],
                         "respelt": respelt, "written": clip(entry["example"]), "respelt_file": clip(respelt)})

    def run(row):
        for name, text in ((row["written"], row["example"]), (row["respelt_file"], row["respelt"])):
            if not (folder / name).exists():
                scratch = folder / (name + ".tmp")
                scratch.write_bytes(post("/api/v1/tts", {"text": text, "voice_id": voice_id}))
                scratch.replace(folder / name)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(run, jobs))
    wanted = {row[k] for row in jobs for k in ("written", "respelt_file")}
    for stale in folder.glob("*.wav"):
        if stale.name not in wanted:
            stale.unlink()
    _write(folder / "slang.json", {"voice": voice, "rows": jobs})
    print(len(jobs), "terms")
    page(out)


# --- the approval page ------------------------------------------------------------------------------

PAGE_STYLE = """
:root{color-scheme:dark;font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif;background:#101a1e;color:#fcf1dc}
body{margin:0 auto;max-width:1500px;padding:1.5rem clamp(1rem,4vw,3rem) 6rem;line-height:1.5}
h1{font-size:2.4rem;margin:0}h2{margin:2.6rem 0 .2rem;font-size:1.7rem;color:#f3c675}p{margin:.3rem 0}
.muted{color:#adbdbb}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(21rem,1fr));gap:.8rem;margin-top:.8rem}
.voice{background:#152327;border:1px solid #35454a;border-radius:.4rem;padding:1rem}
.voice:has(input:checked){border-color:#f3c675;background:#1d2a25}
.voice h3{margin:0;font-size:1.2rem}.voice label{display:flex;gap:.5rem;align-items:center;cursor:pointer}
audio{width:100%;height:2.2rem;margin:.25rem 0 .1rem}.clip{margin-top:.7rem}.clip q{font-style:italic}
.tag{font-size:.78rem;color:#86bdb1;font-weight:700}.warn{color:#f0a070;font-size:.82rem}
details{margin:.4rem 0;color:#adbdbb;font-size:.9rem}textarea{width:100%;background:#121a1c;color:inherit;border:1px solid #35454a;padding:.5rem;font:inherit}
.bar{position:fixed;left:0;right:0;bottom:0;background:#101a1ef2;border-top:1px solid #35454a;padding:.7rem 1.5rem;display:flex;gap:1rem;align-items:center}
button{font:inherit;font-weight:700;padding:.5rem 1rem;border:0;border-radius:.25rem;background:#f3c675;color:#251b0d;cursor:pointer}
table{border-collapse:collapse;width:100%;margin-top:.8rem}td,th{border-top:1px solid #35454a;padding:.45rem .5rem;text-align:left;vertical-align:top}
"""

PAGE_SCRIPT = """
const key='degencity-rio:voice-picks';const saved=JSON.parse(localStorage.getItem(key)||'{}');
for(const el of document.querySelectorAll('[data-pick]')){const id=el.name;if(el.type==='radio'){el.checked=saved[id]===el.value}else{el.value=saved[id]||''}
 el.addEventListener('input',()=>{saved[id]=el.value;localStorage.setItem(key,JSON.stringify(saved));count()})}
function count(){const n=document.querySelectorAll('input[type=radio]:checked').length;document.querySelector('#count').textContent=n+' picked'}
document.querySelector('#copy').addEventListener('click',async()=>{const lines=[];
 for(const s of document.querySelectorAll('section[data-id]')){const id=s.dataset.id;const pick=s.querySelector('input[type=radio]:checked');const note=s.querySelector('textarea').value.trim();
  lines.push(id+': '+(pick?pick.value:'none')+(note?' — '+note:''))}
 for(const el of document.querySelectorAll('input[data-slang]:checked'))lines.push('slang '+el.name.slice(6)+': '+el.value);
 await navigator.clipboard.writeText(lines.join('\\n'));document.querySelector('#count').textContent='Copied'});
document.addEventListener('play',e=>{for(const a of document.querySelectorAll('audio'))if(a!==e.target)a.pause()},true);count();
"""


def page(out):
    spec = json.loads((out / "spec.json").read_text(encoding="utf-8"))
    e = html.escape
    parts = []
    for sheet in spec["sheets"]:
        records = [r for r in (_read(out / sheet["id"] / c["key"] / "candidate.json") for c in sheet["candidates"]) if r]
        cards = []
        for record in records:
            base = f"{sheet['id']}/{record['key']}"
            clips = [("Anchor", record["anchor"].get("text", sheet["anchor"]), None, record["anchor"])] + [
                (f"Line {i}", line["text"], line.get("control"), line) for i, line in enumerate(record["lines"], 1)]
            body = []
            for label, text, control, clip in clips:
                notes = [f"{clip['pitch']:.0f} Hz"]
                if clip.get("take", "as directed") not in ("as directed", "as written"):
                    notes.append(clip["take"])
                if "drift" in clip:
                    notes.append(f"drift {clip['drift']}")
                warn = "" if clip["passed"] else f"<div class=warn>Check this one. Heard as: “{e(clip.get('said', ''))}”</div>"
                body.append(f"<div class=clip><span class=tag>{label}{' · ' + e(control) if control else ''} · {' · '.join(notes)}</span>"
                            f"<audio controls preload=none src=\"{base}/{clip['path']}\"></audio><q>{e(text)}</q>{warn}</div>")
            cards.append(f"<div class=voice><label><input type=radio data-pick name=\"{sheet['id']}\" value=\"{record['key']} {e(record['voice_id'])}\">"
                         f"<h3>{record['key']} · {e(record['idea'])}</h3></label>"
                         f"<details><summary>Voice description</summary>{e(record['description'])}</details>{''.join(body)}</div>")
        parts.append(f"<section data-id=\"{sheet['id']}\"><h2>{e(sheet.get('name', sheet['id']))}</h2>"
                     f"<p class=muted>Expected pitch {sheet['pitchHz'][0]:.0f}–{sheet['pitchHz'][1]:.0f} Hz</p>"
                     + (f"<div class=grid>{''.join(cards)}</div>" if cards else "<p class=warn>No voice rendered for this person yet.</p>") +
                     f"<p><textarea data-pick name=\"{sheet['id']}:note\" rows=2 placeholder=\"Notes for this voice\"></textarea></p></section>")
    slang_file = out / "slang/slang.json"
    if _read(slang_file):
        slang = _read(slang_file)
        rows = "".join(
            f"<tr><td><b>{e(r['term'])}</b><br><span class=muted>{e(r['meaning'])}</span></td>"
            + "".join(f"<td><label><input type=radio data-pick data-slang name=\"slang:{e(r['term'])}\" value=\"{value}\"> {e(text)}</label>"
                      f"<audio controls preload=none src=\"slang/{clip}\"></audio></td>"
                      for value, text, clip in (("as written", r["example"], r["written"]), (r["say"], r["respelt"], r["respelt_file"])))
            + "</tr>" for r in slang["rows"])
        parts.append(f"<section><h2>Names and slang: how they are said</h2><p class=muted>The same sentence sent to the voice two ways, spoken by {e(slang['voice'])}. "
                     f"Pick the one that sounds right. Your picks become one pronunciation list used for every character.</p>"
                     f"<table><tr><th>Term</th><th>As the script spells it</th><th>Respelt for the voice</th></tr>{rows}</table></section>")
    document = (f"<!doctype html><meta charset=utf-8><title>DegenCity Rio · Voice auditions</title><style>{PAGE_STYLE}</style>"
                "<h1>Voice auditions</h1><p class=muted>Each voice is locked from its anchor recording. Every line under it was cloned from that anchor, "
                "so what you hear here is what the game gets. Pick one per person, add notes, then copy your picks.</p>"
                f"{''.join(parts)}<div class=bar><button id=copy type=button>Copy picks</button><span id=count></span></div><script>{PAGE_SCRIPT}</script>")
    (out / "index.html").write_text(document, encoding="utf-8")
    print(out / "index.html")


def self_test():
    rate = 48000
    t = np.arange(rate * 2) / rate
    for hz in (70.0, 110.0, 205.0, 290.0, 500.0):
        tone = sum(np.sin(2 * np.pi * hz * k * t) / k for k in range(1, 12)) * 0.2
        got = measure_samples(tone, rate)["pitch"]
        assert abs(got / hz - 1) < 0.04, (hz, got)
    assert heard("It's a good shirt, cara.", "it's a good shirt kara", {"cara"}) == 1.0
    assert heard("I'm thirty-seven. Stop it.", "I'm 37. Stop it.") == 1.0
    assert heard("Leave my radio alone.", "leave my radio") == 0.75
    assert _within(100, 105, 140, 0.12) and not _within(80, 105, 140, 0.12)
    assert heard("Go home. Sleep.", "Go home. Sleep. Go home. Sleep. And do not come back here again.") < MIN_MATCH
    LEXICON.update({"mermão": "mairmown", "meu filho": "mayoo feelyoo", "fala sério": "fala sehrioo", "fala": "fahla"})
    assert spoken("Mermão, eat, meu filho. Mermãozinho stays.") == "mairmown, eat, mayoo feelyoo. Mermãozinho stays."
    assert spoken("Fala sério, Nando. Fala!") == "fala sehrioo, Nando. fahla!"
    assert spoken(unicodedata.normalize("NFD", "Hold on, mermão.")) == "Hold on, mairmown."
    LEXICON.clear()
    print("ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    r = commands.add_parser("render")
    r.add_argument("spec", type=Path)
    r.add_argument("--only", nargs="*", default=[], help="cast ids to render; default all")
    s = commands.add_parser("slang")
    s.add_argument("spec", type=Path)
    s.add_argument("--voice", required=True, help="rendered candidate to speak the test, e.g. leo/A")
    p = commands.add_parser("page")
    p.add_argument("folder", type=Path)
    commands.add_parser("self-test")
    args = parser.parse_args()
    if args.command == "render":
        render(args.spec, set(args.only))
    elif args.command == "slang":
        slang_test(args.spec, args.voice)
    elif args.command == "page":
        page(args.folder)
    else:
        self_test()
