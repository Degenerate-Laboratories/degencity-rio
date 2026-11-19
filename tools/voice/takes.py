"""Record and review individual voice takes on the authoring workstation."""

import argparse
import contextlib
import difflib
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import uuid
import wave

API = "https://api.elevenlabs.io/v1"


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2).encode("utf-8") + b"\n"


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


def save(path, blob):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        name = Path(tmp.name)
        try:
            tmp.write(blob)
            tmp.flush()
            os.fsync(tmp.fileno())
        except BaseException:
            name.unlink(missing_ok=True)
            raise
    try:
        os.replace(name, path)
    finally:
        name.unlink(missing_ok=True)


@contextlib.contextmanager
def lock(folder):
    # Concurrent processes sharing one workspace should issue one paid request.
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / ".lock").open("a+b") as stream:
        if os.name == "nt":
            import msvcrt
            if stream.tell() == 0:
                stream.write(b"0")
                stream.flush()
            stream.seek(0)
            msvcrt.locking(stream.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(stream, fcntl.LOCK_EX)
        yield


def read_script(file):
    text = file.read_text(encoding="utf-8-sig").strip()
    if not text:
        raise ValueError("The approved script is empty")
    return text


def wav_info(blob):
    with wave.open(io.BytesIO(blob), "rb") as audio:
        rate = audio.getframerate()
        frames = audio.getnframes()
        if audio.getnchannels() != 1 or audio.getsampwidth() != 2 or audio.getcomptype() != "NONE":
            raise ValueError("Use a mono 16-bit linear PCM WAV master")
        if frames == 0 or rate <= 0 or len(audio.readframes(frames)) != frames * 2:
            raise ValueError("WAV is empty or truncated")
        return {"rateHz": rate, "frames": frames, "durationSeconds": frames / rate, "sha256": sha(blob)}


def as_wave(pcm, rate):
    if not pcm or len(pcm) % 2:
        raise ValueError("ElevenLabs returned incomplete signed 16-bit PCM")
    result = io.BytesIO()
    with wave.open(result, "wb") as writer:
        writer.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        writer.writeframes(pcm)
    return result.getvalue()


def post(url, content_type, data):
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key:
        raise ValueError("Set ELEVENLABS_API_KEY in the authoring environment")
    req = urllib.request.Request(url, method="POST", data=data, headers={
        "Content-Type": content_type, "xi-api-key": key,
    })
    # A rerouted paid POST should never be replayed with the workspace key.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=180) as response:
            return response.read(), response.headers.get_content_type(), response.headers.get("request-id")
    except urllib.error.HTTPError as error:
        raise ValueError(f"ElevenLabs returned HTTP {error.code}; inspect request/model and account access") from None


def master(args, request=post):
    if args.action == "import":
        data = args.audio.read_bytes()
        wav_info(data)
        spec = {"action": "import", "wavSha256": sha(data)}
    else:
        body = {"model_id": args.model, "text": read_script(args.script)}
        if args.seed is not None:
            if not 0 <= args.seed <= 4294967295:
                raise ValueError("TTS seed must fit an unsigned 32-bit integer")
            body["seed"] = args.seed
        if args.settings:
            settings = json.loads(args.settings.read_text(encoding="utf-8"))
            if not isinstance(settings, dict):
                raise ValueError("Voice settings must be a JSON object")
            body["voice_settings"] = settings
        if args.language:
            if args.model == "eleven_multilingual_v2":
                raise ValueError("eleven_multilingual_v2 uses language detection; omit --language for this model")
            body["language_code"] = args.language
        spec = {"action": "render", "voice": args.voice, "output_format": f"pcm_{args.rate}", "body": body}
    folder = args.workspace / "takes" / sha(encode(spec))
    target = folder / "line.wav"
    result = {"action": args.action, "audio": str(target), "receipt": str(folder / "take.json"), "cached": target.exists()}
    if args.dry_run:
        return result
    with lock(folder):
        cached = target.is_file()
        request_id = None
        if cached:
            data = target.read_bytes()
        elif args.action == "render":
            voice = urllib.parse.quote(args.voice, safe="")
            pcm, mime, request_id = request(f"{API}/text-to-speech/{voice}?output_format=pcm_{args.rate}",
                                            "application/json", encode(body))
            if mime not in ("audio/pcm", "audio/l16", "audio/mpeg", "audio/basic", "application/octet-stream", "audio/raw"):
                raise ValueError(f"Unexpected PCM response content type {mime}")
            if pcm.startswith((b"ID3", b"RIFF", b"OggS")):
                raise ValueError("Provider returned a container instead of the requested raw PCM")
            data = as_wave(pcm, args.rate)
        details = wav_info(data)
        receipt = folder / "take.json"
        if cached and receipt.is_file():
            if json.loads(receipt.read_text(encoding="utf-8"))["master"]["sha256"] != details["sha256"]:
                raise ValueError(f"Cached master checksum mismatch in {folder}")
        else:
            if not cached:
                save(target, data)
            save(receipt, encode({"version": 1, "source": spec, "requestId": request_id, "master": details}))
        result["cached"] = cached
        return result


def multipart(fields, file):
    boundary = uuid.uuid4().hex
    chunks = []
    for key, value in fields.items():
        chunks.extend([f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n'.encode(),
                       value.encode(), b"\r\n"])
    chunks.extend([f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="line.wav"\r\n'.encode(),
                   b"Content-Type: audio/wav\r\n\r\n", file, f"\r\n--{boundary}--\r\n".encode()])
    return f"multipart/form-data; boundary={boundary}", b"".join(chunks)


def words(text):
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFC", text).casefold())


def transcribe(args, request=post):
    audio = args.audio.read_bytes()
    master_info = wav_info(audio)
    text = read_script(args.script)
    fields = {"model_id": args.model, "timestamps_granularity": "word", "tag_audio_events": "false"}
    if args.language:
        fields["language_code"] = args.language
    spec = {"sourceSha256": sha(audio), "fields": fields}
    folder = args.workspace / "transcripts" / sha(encode(spec))
    raw = folder / "scribe.json"
    review = folder / "reviews" / sha(text.encode("utf-8"))
    result = {"action": "transcribe", "cached": raw.is_file(), "transcript": str(raw),
              "review": str(review / "review.json"), "captions": str(review / "captions.json")}
    if args.dry_run:
        return result
    with lock(folder):
        result["cached"] = raw.is_file()
        if raw.is_file():
            transcript = json.loads(raw.read_bytes())
        else:
            mime, data = multipart(fields, audio)
            reply, _, request_id = request(f"{API}/speech-to-text", mime, data)
            transcript = json.loads(reply)
            if not isinstance(transcript.get("text"), str) or not isinstance(transcript.get("words"), list):
                raise ValueError("Scribe response lacks text or timestamped words")
            save(raw, encode(transcript))
            save(folder / "source.json", encode({**spec, "requestId": request_id}))
        expected = words(text)
        heard = words(transcript["text"])
        diff = difflib.SequenceMatcher(None, expected, heard, autojunk=False).get_opcodes()
        changes = [{"change": op, "expected": expected[a:b], "heard": heard[c:d]}
                   for op,a,b,c,d in diff if op != "equal"]
        timed = [w for w in transcript["words"] if w.get("type") == "word"
                 and isinstance(w.get("start"),(float,int)) and isinstance(w.get("end"),(float,int))]
        duration = master_info["durationSeconds"]
        # One authored cue per short take. Absolute times follow the unchanged WAV.
        start = max(0, min(duration, timed[0]["start"])) if timed else 0
        end = min(duration, timed[-1]["end"]) if timed else duration
        if end <= start:
            start, end = 0, duration
        review.mkdir(parents=True, exist_ok=True)
        save(review / "captions.json", encode([{"start":start, "end":end, "text":text}]))
        save(review / "review.json", encode({"master": master_info, "script":text, "heard":transcript["text"],
                                             "differences":changes, "timedWords":len(timed),
                                             "matchesText":not changes and bool(expected) and bool(timed)}))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    render = commands.add_parser("render", help="Render an approved text file as a mono WAV")
    render.add_argument("--voice", required=True, help="Licensed ElevenLabs voice ID")
    render.add_argument("--model", default="eleven_multilingual_v2")
    render.add_argument("--rate", type=int, default=24000, choices=[16000,22050,24000,32000,44100,48000])
    render.add_argument("--seed", type=int)
    render.add_argument("--settings", type=Path, help="Optional ElevenLabs voice_settings JSON")
    imported = commands.add_parser("import", help="Register a locally recorded mono PCM master")
    speech = commands.add_parser("transcribe", help="Run Scribe and compare the take with the approved script")
    speech.add_argument("--model", default="scribe_v2")
    for action in (render, speech):
        action.add_argument("--script", required=True, type=Path, help="One approved line, UTF-8")
        action.add_argument("--language", help="Optional model-supported language code")
    for action in (imported, speech):
        action.add_argument("--audio", required=True, type=Path)
    for action in (render, imported, speech):
        action.add_argument("--workspace", required=True, type=Path, help="Private authoring directory")
        action.add_argument("--dry-run", action="store_true", help="Show the plan and local cache without writing or calling a service")
    args = parser.parse_args()
    result = transcribe(args) if args.action == "transcribe" else master(args)
    print(encode(result).decode().strip())


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, wave.Error, EOFError) as error:
        sys.exit(str(error))
