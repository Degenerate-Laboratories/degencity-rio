# Recording and reviewing a dialogue take

Use one UTF-8 file per approved line and performance. Keep the original script, take receipts, consent or voice-library license, source recording, transcription, and Claire bake in a private authoring workspace. Record the selected language, speaker, intended delivery and pronunciation with the line. Compare a reference take across sessions to keep vocal level, tone and accent consistent. Each accepted take should contain one clean voice with natural silence at its beginning and end. Mix music, effects, and room ambience during playback.

## Cast voices

The original quest ensemble uses synthetic Pioneer voices designed from written descriptions and locked from anchor recordings. The campaign opener and the new Mãe and Nando performances use the project’s ElevenLabs cast. The cast speaks English with Rio slang. [Audition tool](../tools/voice/audition.py) · [Slang glossary](../game-content/story/slang.md)

A voice described in text on every request comes back as a different speaker each time. A voice ID minted from a description holds better, but its reference is two seconds long. The steady method is to speak a 45 to 60 word anchor passage with the designed voice and mint the game voice from that recording. The service derives the ID from the audio, so the anchor WAV is the voice and the same file always gives the same ID. Keep approved anchors with the private authoring files.

```sh
python3 tools/voice/audition.py render artifacts/private-authoring/voices/spec.json
python3 tools/voice/audition.py slang  artifacts/private-authoring/voices/spec.json --voice leo/A
open artifacts/private-authoring/voices/index.html
```

`spec.json` holds three candidate descriptions, an expected pitch band, an anchor passage and three audition lines for each person, plus the slang glossary and a `lexicon` of script spelling to spoken spelling. The lexicon applies to every speaker, so a name or slang word is said one way throughout. The service reads Portuguese spelling as one word. Respellings with capitals or hyphens are read in pieces, so write a respelling as one lowercase word.

`render` measures and judges every clip on disk again on each run, keeps what passes and renders the rest again. A design or anchor must sit in the sheet's pitch band. A line must stay within 45 percent above or 30 percent below its anchor's median pitch, within 7.8 on the tool's drift measure, and transcribe back to at least 70 percent of its words with no extra speech. The page marks any clip that still fails.

The drift measure compares spectral envelopes. A line sits a median of 4 from its own anchor and another cast member a median of 10.5, and the two ranges overlap: about one in six clips of another character falls inside the limit. It catches a voice that has broken away. It does not prove that two clips are the same speaker, so approval is by ear.

Loud delivery directions such as shouting push a cloned voice to roughly twice its pitch, which measures as another speaker. Quiet directions hold. A line that leaves its voice is tried again without the direction, then without exclamation marks, and the page says which take it kept. Minting the anchor with `prompt_text` holds pitch slightly tighter and the service then refuses directions for that ID.

Only described, synthetic voices belong in this pipeline. Do not mint a voice from a recording of a real person without their written consent.

## Campaign auditions

Compare the three matched English readings for each ride character in the private `voices/campaign-audition/index.html` sheet. Mãe and Nando currently use the second reading for their respective roles. The selected voice IDs and design requests stay beside their auditions. `tools/voice/campaign.py` records each campaign line against that selection and ships the indexed local Opus files.

The private ending screenplay has its own cue sheet and recording workflow. It checks the selected cast against the archived receipt and keeps review takes separate from shipped dialogue. [Ending review voice workflow](../tools/ending-review/VOICES.md)

## Quest lines

`tools/voice/lines.py` records the game's spoken job, phone and Duda lines. Its sheet (`artifacts/private-authoring/voices/lines.json`) maps each speaker to an audition candidate and lists each line with its caption exactly as the game shows it. Every take passes the same pitch, drift and transcription gates as an audition line. The masters and the review page `lines.html` stay with the private files. The game gets mono Opus in `public/sound/lines/` and a manifest from caption to file and length. `src/client/dialogue-voice.ts` plays a clip when its caption shows, stops it when the next caption replaces it, and holds the caption until the line ends. Lines built from street names or prices stay caption-only.

```sh
python3 tools/voice/lines.py artifacts/private-authoring/voices/lines.json
open artifacts/private-authoring/voices/lines.html
```

Run `make check-voices` to check the shipped voice banks against the live campaign, prologue, city phone, street jobs, ambient barks and ending cues. The check exits with an error for a missing cast take, including an existing prologue recording whose speaker or script has changed. See [the line inventory](VOICE-AUDIT.md) for the documented caption-only lines and the witness awaiting casting.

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

## Ending narrator

The private archive for `make rival-table` holds the original five films in `voices/ending-review/narration-pass/prior`. This pass adds the narrator, the dance and the picture cues once. Keep those originals separate from the live mixes. `make gang-table` assembles the two Tabajaras films. Inspect either pass with `ARGS=--plan` before recording. Keep the approved masters with their matching dialogue and timelines.

George, the ElevenLabs premade voice, performs the ending Narrator in English. Use the model and voice settings in `artifacts/private-authoring/voices/narrator.json`. Record alternate seeds and keep the selected seed and request ID with each take. Credit George as “Narrator”.

The five standard mixes have 18 checked cues. Deadline, ransom and police each have two. Each rival and gang cut has six. Both spare cuts share the two recordings over the yacht party and Bruna’s dance. The Pluma Dourada samba plays under those lines and comes forward for the last 4.665 seconds. Each stereo score carries the chorus from 67.90 to 87.90 seconds of the original club recording. The Music slider controls the song independently of George. In Fetch, George reads over the first title card and the closing balcony shot. Run `make check-ending-narrator ARGS=dist` after building to verify all 30 cues against the cue sheet.
