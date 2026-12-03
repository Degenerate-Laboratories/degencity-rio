# Ending review voices

`review/endings/voice-takes.json` pairs each editorial line with its speaker, scene ID, delivery note and local audio. A **line take** contains the exact words. A **voice reference** carries its own transcript and lets the director audition the same cast member speaking different words. Keep the draft text and scene ID synchronized with `review/endings/scenes.json`. Text changes in a review note do not authorize recording.

To bring the cue sheet up to date, sync the screenplay from the repository root. Matching scene, speaker and words retain their approved take. The plan lists each actor and delivery note.

```sh
python3 tools/ending-review/voices.py sync
python3 tools/ending-review/voices.py plan
python3 tools/ending-review/voices.py verify
```

The tool verifies the archived reference against the campaign audio index, the recording receipt and the current cast selection. It reuses the campaign selections for Nando, Tomé, Luana and Léo on ElevenLabs. Ferraz’s approved campaign voice uses Pioneer. Keys, provider voice IDs, request receipts and recording masters stay in the private authoring workspace.

After separate authorization for a specific recording, pass its cue ID to `record`. The command makes a paid request only when the exact private master is missing. It prints the local master path. Listen for the scripted words, name pronunciation, delivery and room tone. After accepting the recording, `attach` encodes the same mono Opus mix as the campaign and links it in the editorial sheet.

```sh
python3 tools/ending-review/voices.py record ransom-speech-luana
python3 tools/ending-review/voices.py attach ransom-speech-luana
```

The ElevenLabs adapter uses the existing campaign speech model and key configuration in `tools/voice/story.py`. A cue's optional `delivery` field adds a bracketed performance direction to the synthesis request. The verified screenplay and its caption use the untagged `text`. For Ferraz, the authoring Python environment needs NumPy and the existing Pioneer credential used by `tools/voice/audition.py`. Private master audio and the exact provider requests live under `artifacts/private-authoring/voices/ending-review/masters/`. Identical words, cast and delivery share a master. The review board plays local Opus.

The current 41 cues use 40 recordings. Tomé’s call across the pool appears twice with the same delivery. Four recordings came from the shipped voice bank. Each new performance has a local master checksum and selected-cast receipt. The private `ending-review/transcripts/` folder holds independent Whisper transcriptions indexed by the encoded file’s SHA-256. Those results preserve the recognizer’s spelling of names such as Lu and Tomé.

## Complete ending reads

After each line has its exact cast recording, run `python3 tools/ending-review/mix-cuts.py`. The compiler checks the speaker, script and master checksum before it schedules dialogue. It exports the deadline, ransom and police endings and both rival outcomes. The two rival cuts share their opening performances.

Each export includes a continuous Opus review mix, a sample-aligned 48 kHz 24-bit mono dialogue WAV, and a UTF-8 Fountain screenplay. The manifest `review/endings/ending-audio.json` gives each scene and line a start and end in seconds from the beginning of its cut. The review mix uses the project's existing sound library and Farofa recording for a few transitions. The WAV keeps the dialogue and its editorial pauses for picture editing. The local board and all ending audio sit outside the playable build.
