# Loading-screen cast artwork

The nine cast sheets were supplied for this game on November 18, 2026. Their approved uses are the loading montage and character development. Original PNGs measure 1536 × 1024. The published WebP slides preserve the complete compositions.

[Source filenames, SHA-256 hashes and character crop offsets](../../scripts/cast-sources.json) · [Slide order and dimensions](../../public/loading/cast.json)

## Rebuild the images

Pass the directory containing the original PNGs to either command. The scripts verify the original hashes first.

```sh
python3 scripts/build-loading-cast.py /path/to/originals
python3 scripts/prepare-meshy-inputs.py /path/to/originals
```

The first command resizes each painting with Lanczos to 1280 × 853 and encodes it using WebP quality 75, method 6. The second writes full-height front and back crops, a contact sheet and a hash manifest under the local `artifacts/meshy-inputs/` directory.
