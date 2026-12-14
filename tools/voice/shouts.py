"""Street shouts: short yelled lines and wordless screams for the crowd, recorded on ElevenLabs and bundled.

    make shout-voices
    python3 tools/voice/shouts.py --decks   # G5 only

The lines below are spoken by stock ElevenLabs voices (nobody in the cast) in Portuguese; the screams come from the
sound-effects API. Masters and the record of every request stay in artifacts/private-authoring/voices/shout-takes/.
The game gets mono Opus in public/sound/voice/ and manifest.json, group -> kind -> files, which
src/client/city-sound.ts plays at random. Each spoken take is transcribed and kept only if the words came back, so a
direction read aloud or a wrong line never ships. A line is recorded again only when its text, voice or model changes.

The key is ELEVENLABS_API_KEY or ELEVEN_LABS_API_KEY, from the environment or the repo's Git-ignored .env. Requests
go one at a time: the plan allows two at once.
"""

import datetime
import hashlib
import json
import re
import subprocess
import sys
import unicodedata
import urllib.request
import uuid
from pathlib import Path

from story import API, ROOT, SPEECH, key, post

TAKES, PUBLIC = ROOT / "artifacts/private-authoring/voices/shout-takes", ROOT / "public/sound/voice"
VOICES = {  # ElevenLabs stock voices
    "sarah": "EXAVITQu4vr4xnSDxMaL", "laura": "FGY2WhTYpPnrIDTdsKH5", "jessica": "cgSgspJ2msm6clMCkdW9", "matilda": "XrExE9yKIg1WjnnlVkGX",
    "lily": "pFZP5JQG7iQjIQuC4Bku", "alice": "Xb7hH8MSUJpSbSDYk0k2", "charlie": "IKne3meq5aSn9XLyUdCD", "liam": "TX3LPaxmHKxFdv7VOQHJ",
    "will": "bIHbv24MWmeRgasZH58o", "chris": "iP95p4xoKVk53GoZ742B", "brian": "nPczCjzI2devNBz1zQrb", "bill": "pqHfZKP75CvOlQylNhV4",
    "harry": "SOYHLrjzK2X1ezoPC6cr", "adam": "pNInz6obpgDQGcFmaJgB", "callum": "N2lVS1w4EtoT3dr4eOWO", "roger": "CwhRBWXzGAHq8TQ4Fs17",
}
# group -> kind -> (voice, line). Residents of the morro caught in the fight, then the Coruja crews.
SPOKEN = {"morro": {
    "run": [("laura", "Corre, corre!"), ("liam", "Tiroteio! Corre!"), ("matilda", "Sai da rua! Sai da rua!"), ("will", "Vai, vai, vai!"),
            ("jessica", "Tão atirando, corre!"), ("bill", "Entra, entra!")],
    "hide": [("sarah", "Abaixa! Abaixa!"), ("chris", "Atrás do carro!"), ("lily", "Pra dentro, menino!"), ("brian", "Fecha a porta!")],
    "cower": [("alice", "Meu Deus do céu!"), ("jessica", "Não, não, não!"), ("bill", "Pelo amor de Deus!"), ("matilda", "Ai, meu pai!")],
    "beg": [("charlie", "Não atira! Sou morador!"), ("sarah", "Morador! Morador!"), ("will", "Tô desarmado!"), ("lily", "Calma, moço, calma!"),
            ("liam", "Não fiz nada!")],
    "hit": [("chris", "Ai! Me acertaram!"), ("laura", "Socorro!"), ("alice", "Me ajuda, pelo amor de Deus!"), ("charlie", "Ai, minha perna!")],
    "gun": [("brian", "É tiro! É tiro!"), ("matilda", "Olha o tiro!"), ("liam", "Abaixa todo mundo!"), ("sarah", "Ele tá armado!")],
    "body": [("lily", "Mataram ele!"), ("will", "Tem gente caída aqui!"), ("jessica", "Chama alguém!")],
    "launcher": [("harry", "Olha o foguete!"), ("adam", "Lança! Lança!"), ("callum", "Manda o rojão!")],
    "taunt": [("adam", "Aqui é Coruja!"), ("harry", "Sobe não, moleque!"), ("callum", "Pega ele!"), ("roger", "Fecha o beco! Fecha!"),
              ("harry", "Derruba ele!"), ("roger", "Volta pra Santa Marta!")],
}}
# group -> kind -> (name, seconds, sound-effects prompt): wordless, mixed in with the lines of that kind.
SCREAMS = {"morro": {
    "run": [("scream-woman", 1.6, "a woman's short terrified scream outdoors in a narrow street, close, dry, no music"),
            ("scream-crowd", 2.6, "several men and women screaming and shouting in panic as they run past in a narrow concrete street, no music, no gunshots")],
    "cower": [("sob-woman", 2.2, "a frightened woman sobbing and gasping while hiding, close, quiet street, no music")],
    "hit": [("cry-man", 1.4, "a man's short cry of pain outdoors, close, dry, no music")],
}}
DIRECTION = "[shouting, panicked] "

# G5 is a separate recording session. It never re-renders the street cast.
if "--decks" in sys.argv:
    DIRECTION = "[shouting excitedly] "
    SPOKEN = {"deck": {
        "cheer": [("laura", "Vai, vai, acelera!"), ("jessica", "Isso! Vai nessa!"), ("matilda", "Vai que é tua, garoto!")],
        "heckle": [("alice", "Sai daí, porra!"), ("will", "Ô polícia, vai se foder!"), ("sarah", "Deixa o cara em paz, caralho!")],
    }}
    SCREAMS = {"deck": {"party": [
        ("whoop", 2.1, "Small group of young adult women and two men cheering a passing speedboat in the open air, excited high whoops, two whistles and claps, close and natural, no words, no music, no engine"),
        ("impact", 1.6, "Single heavy fiberglass speedboat hull crunch with a metal rail clanging, then a short loud splash of seawater, outdoors, no voices, no music"),
        ("plunge", 1.6, "Close dive into the ocean, a sharp splash immediately muffled underwater by a fizzing mass of rising air bubbles and a deep blue ocean hush, no voices, no music"),
    ]}}



def plain(text):
    return re.sub(r"[^a-z ]", "", unicodedata.normalize("NFD", text.lower()).encode("ascii", "ignore").decode())


def heard(master, language="pt"):
    """What the transcriber makes of a take."""
    boundary = uuid.uuid4().hex
    body = b"".join([f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in (("model_id", "scribe_v1"), ("language_code", language))]
                    + [f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="take.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n'.encode(), master.read_bytes(), f"\r\n--{boundary}--\r\n".encode()])
    request = urllib.request.Request(API + "/speech-to-text", body, {"xi-api-key": key(), "content-type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(request, timeout=180) as reply:
        return json.load(reply).get("text", "")


def bundle(master, out):
    # Cut the silence at both ends so a shout starts on the frame it is asked for.
    trim = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(master), "-af", trim + "loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "1", "-ar", "48000",
                    "-c:a", "libopus", "-b:a", "40k", "-application", "voip", str(out)], check=True)
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)], check=True, capture_output=True, text=True).stdout)


def main():
    TAKES.mkdir(parents=True, exist_ok=True)
    record_path, manifest_path = TAKES / "record.json", PUBLIC / "manifest.json"
    record = json.loads(record_path.read_text(encoding="utf-8")) if record_path.exists() else {}
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    today, refused = datetime.date.today().isoformat(), []

    def keep(name, entry, master, group, kind):
        seconds = bundle(master, PUBLIC / f"{name}.ogg")
        record[name] = {**entry, "master": master.name, "sha256": hashlib.sha256(master.read_bytes()).hexdigest(), "seconds": round(seconds, 2), "date": record.get(name, {}).get("date", today)}
        record_path.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        files = manifest.setdefault(group, {}).setdefault(kind, [])
        if f"{name}.ogg" not in files:
            files.append(f"{name}.ogg")

    for group, kinds in SPOKEN.items():
        for kind, rows in kinds.items():
            for i, (voice, text) in enumerate(rows, 1):
                name = f"{group}-{kind}-{i}"
                # A take that leaves the words is tried again plainer: without the direction, then on another seed.
                for attempt, (direction, seed) in enumerate(((DIRECTION, 1), ("", 1), (DIRECTION, 2))):
                    ask = {"text": direction + text, "model_id": SPEECH, "seed": seed, "language_code": "pt"}
                    stamp = hashlib.sha256(json.dumps([VOICES[voice], ask], sort_keys=True).encode()).hexdigest()[:12]
                    master = TAKES / f"{name}-{stamp}.mp3"
                    if record.get(name, {}).get("master") == master.name and (PUBLIC / f"{name}.ogg").exists():
                        break
                    if not master.exists():
                        master.write_bytes(post(f"/text-to-speech/{VOICES[voice]}?output_format=mp3_44100_192", ask, raw=True))
                    said = heard(master)
                    want, got = plain(text).split(), plain(said).split()
                    if sum(w in got for w in want) >= max(1, len(want) - 1) and len(got) <= len(want) + 2:
                        keep(name, {"kind": "speech", "group": group, "shout": kind, "text": text, "request": ask, "voice": voice, "voice_id": VOICES[voice],
                                    "tool": "ElevenLabs text to speech", "transcript": said, "attempt": attempt + 1}, master, group, kind)
                        print("ok ", name, voice, "·", said)
                        break
                    print("no ", name, voice, "heard:", said)
                else:
                    refused.append(name)
    for group, kinds in SCREAMS.items():
        for kind, rows in kinds.items():
            for name, seconds, prompt in rows:
                name = f"{group}-{kind}-{name}"
                ask = {"text": prompt, "duration_seconds": seconds, "prompt_influence": .55}
                master = TAKES / f"{name}-{hashlib.sha256(json.dumps(ask, sort_keys=True).encode()).hexdigest()[:12]}.mp3"
                if record.get(name, {}).get("master") == master.name and (PUBLIC / f"{name}.ogg").exists():
                    continue
                if not master.exists():
                    master.write_bytes(post("/sound-generation", ask, raw=True))
                keep(name, {"kind": "effect", "group": group, "shout": kind, "request": ask, "tool": "ElevenLabs sound-generation API"}, master, group, kind)
                print("ok ", name)
    if "--decks" in sys.argv:  # Only the chase loads these clips.
        return
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(sum(len(f) for kinds in manifest.values() for f in kinds.values()), "clips in the manifest; refused:", refused or "none")


if __name__ == "__main__":
    main()
