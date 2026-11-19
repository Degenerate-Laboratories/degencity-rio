# Recording and reviewing a dialogue take

Use one UTF-8 file per approved line and performance. Keep the original script, take receipts, consent or voice-library license, source recording, transcription, and Claire bake in a private authoring workspace. Record the selected language, speaker, intended delivery and pronunciation with the line. Compare a reference take across sessions to keep vocal level, tone and accent consistent. Each accepted take should contain one clean voice with natural silence at its beginning and end. Mix music, effects, and room ambience during playback.

## Generate or import the master

Set the workspace, approved script path, and voice ID for this session. The following command prints the intended take path and checks the cache. Both this dry run and local WAV import work offline.

```sh
python3 tools/voice/takes.py render --workspace "$VOICE_WORK" \
  --voice "$CAST_VOICE_ID" --script "$LINE_TEXT" --dry-run
```

For an actual generation, expose `ELEVENLABS_API_KEY` to the authoring process through your local credential manager. Invoke the explicit `render` action without `--dry-run`. Tools and keys stay on the authoring workstation. Verify the voice owner's permission for this performance and the selected plan's game-distribution terms. The provider receives the approved text for rendering and the WAV for transcription. [ElevenLabs terms](https://elevenlabs.io/terms-of-use)

The default is `eleven_multilingual_v2` for consistent repeated performances. Supply a licensed Brazilian Portuguese voice and the approved Portuguese script for that locale. Multilingual v2 detects language from the text. For expressive direction where appropriate, select a supported model with `--model`. Individual takes can pin a provider seed and a JSON file of voice settings with `--seed` and `--settings`. Take identity includes all provider inputs. Explicit alternate seeds produce separately retained takes. [ElevenLabs models](https://elevenlabs.io/docs/overview/models) · [Create speech](https://elevenlabs.io/docs/api-reference/text-to-speech/convert)

The default master is mono 24 kHz, 16-bit linear PCM wrapped in a standard WAV container. `--rate 44100` requests the higher sample rate for eligible plans. ElevenLabs documents a Pro-tier requirement at 44.1 kHz. To use an actor recording or an existing accepted master, supply a mono 16-bit PCM WAV to the import action. Keep a higher-resolution studio original separately where available. Both actions return the exact path to `line.wav` and a checksum receipt. [Output formats](https://elevenlabs.io/docs/api-reference/text-to-speech/convert.md)

```sh
python3 tools/voice/takes.py import --workspace "$VOICE_WORK" --audio "$RECORDED_WAV"
```

## Check the take against the script

Set `LINE_WAV` to the returned master path. Run the command with `--dry-run` to inspect its cache state. Invoking `transcribe` as shown sends an uncached WAV to Scribe. A completed take or transcript is reusable from the same workspace without a key. A per-entry process lock serializes concurrent jobs and completed files are published atomically. A network loss after a provider has processed a request can still incur a charge. Check the provider's request history before manually running that failed request again.

```sh
python3 tools/voice/takes.py transcribe --workspace "$VOICE_WORK" \
  --audio "$LINE_WAV" --script "$LINE_TEXT" --language por
```

Scribe v2 returns the transcript and word times. The tool compares case-folded Unicode word sequences with the writer's text and saves word edits to `review.json`. Listen for numbers, names, missing words, clipped consonants, stress and emotion. Read single-line captions against playback and adjust them before acceptance. `captions.json` contains the writer's text and start/end times on the unchanged master. If the provider supplies no usable word timing, the candidate spans the whole take and the review marks the result. Revising the comparison text reuses the same Scribe response. [Create transcript](https://elevenlabs.io/docs/api-reference/speech-to-text/convert)

## Feed the offline chapter

After listening, freeze the master and bake the Claire facial animation against those exact WAV bytes. A new edit, resample or silence trim changes the master hash and requires a new bake. The chapter packer verifies that the source hash in the facial bake matches the recording. For each accepted line, point `audio` at its `line.wav`, `face` at the corresponding Claire `face.json`, and `captions` at the reviewed cue array. Paths in the source chapter are relative to its JSON file. Store private recordings and source takes outside the game's public asset directory. Ship the chapter packer's output. [Chapter packer](../tools/dialogue/pack.py)
