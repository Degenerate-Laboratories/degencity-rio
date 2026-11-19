# Offline voice and facial performance

A writer supplies an approved line, the performer or licensed catalog supplies the voice, and the editor signs off the exact mono WAV and captions. Rendering speech, transcribing it and solving the face are authoring steps. The static game reads one chapter manifest, one quantized curve file and a local Opus clip for each spoken line. Prepare the master and cue array with the [recording workflow](VOICE-RECORDING.md).

## Bake a take

Set `FACE_GENERATE_URL` to your Audio2Face-3D Claire gateway. The client posts a WAV in the multipart field `audio` and expects a JSON face object in response. If the endpoint requires bearer authentication, supply `FACE_GENERATE_TOKEN` in the authoring environment.

```sh
python3 tools/dialogue/bake_face.py "$TAKE/line.wav" "$TAKE/face.json" --endpoint "$FACE_GENERATE_URL"
```

A solved file includes `channels`, `times`, `weights[frame][channel]`, `frame_count` and `fps`. Claire 2.3.1 supplies 52 ARKit columns. Preserve timing and channel metadata from each solve. Read the playback sample rate from the WAV header.

## Compile a chapter

Place the input manifest in the private authoring directory. Paths resolve relative to that manifest. Keep writer text, consent, voice IDs, raw WAVs, STT responses and face solve receipts there. Captions are an array of objects with nonoverlapping `start` and `end` seconds and reviewed `text`.

```json
{
  "id": "chapter-id",
  "lines": [
    {
      "id": "line-id",
      "speaker": "actor-id",
      "audio": "takes/approved/line.wav",
      "face": "takes/approved/face.json",
      "captions": "takes/approved/captions.json"
    }
  ]
}
```

```sh
python3 tools/dialogue/pack.py "$AUTHORING/chapter.json" public/dialogue/chapter-id
```

Requires Python 3 and FFmpeg with libopus. The packer checks the WAV SHA-256 against the solve, checks duration, regular frame timing, channel uniqueness and bounds, and validates captions. It encodes mono 48 kb/s Opus and stores active facial columns as frame-major unsigned bytes. Each quantized value is within 1/510 of the original solve. Byte offsets and names live in the manifest. Source WAV checksums identify accepted takes. Content-addressed assets are written before the manifest is replaced. Use a fresh staging output for release packaging to omit superseded clip hashes.

## Play a line

Call after a player gesture. The `actor` accepts a Three.js object tree, including a VRM's `scene`. Optional `expressions` accepts its VRM expression manager. An explicit aliases object maps source channel names to artist-authored morph or expression names. Exact ARKit actions bind directly, including underscore/case differences. When the rig has no matching mouth actions, available VRM vowel presets approximate the performance. Give a dialogue performer exclusive control of speech morphs for the duration of a take and call the VRM's usual update each frame. Author a mouth interior and lip closure on the actual game model and review its expression ranges.

```ts
import { loadChapter, playLine } from "../dialogue/player";

const chapter = await loadChapter("./dialogue/chapter-id/chapter.json");
const take = await playLine(chapter, "line-id", {
  actor: vrm.scene,
  expressions: vrm.expressionManager,
  caption: text => { subtitleElement.textContent = text; },
  signal: sceneLifetime.signal
});
if (await take.finished === "ended") advanceScene();
```

The player's clock is `audio.currentTime`. It interpolates adjacent frames on screen refresh and updates captions through seeks and pauses. Stopping a line, replacing speech on the same performer, aborting a scene or reaching the end restores the previous rig values and clears captions. Playback setup can reject if audio is unavailable or the browser requires a new user gesture. After setup, `finished` distinguishes natural completion, cancellation and media errors. Each campaign chapter can fetch its local metadata when its scene starts.

## Verification

```sh
node --test tools/dialogue/pack.test.mjs
python3 -B tools/dialogue/bake_face_test.py
```

The tests pack a synthetic one-second tone, check Three.js and VRM interpolation, and verify that invalid input preserves the previous manifest. A local HTTP fixture exercises the face-bake format. Review production takes on the intended actor.
