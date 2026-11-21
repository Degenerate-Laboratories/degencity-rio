# Car preparation

`convert.py` turns a downloaded car model into the three files the Driving / Racing gym loads from
`src/gyms/driving/assets/cars/`: `<id>.glb` (body), `<id>_wheel.glb` (one wheel) and `<id>.json` (measurements
that go into [`src/drive/cars.ts`](../../src/drive/cars.ts)). It needs Blender 5 and, for the final packing
step, gltfpack on PATH.

Open a downloaded `.blend` with scripts disabled and from a folder that holds nothing else:

```sh
blender -b --disable-autoexec source.blend --python tools/cars/convert.py -- \
  '{"id":"trovao","out":"/tmp/cars","length":4.8,"nose":"-y","tris":110000,"drop":"NumberPlate"}'
gltfpack -i /tmp/cars/trovao.glb -o src/gyms/driving/assets/cars/trovao.glb -cc -kn -km -tc
```

What it does: copies every visible mesh with modifiers applied, drops what the `drop` pattern names (ground
planes, badges, plates), turns the nose to −Z, scales to `length`, stands the car on the ground, finds the
four tyres by shape and splits everything inside each tyre's cylinder off as a wheel, moves the origin midway
between the axles, fits the triangle budget, gives procedural materials a plain surface, prefixes the paint and
glass materials so the page can restyle them, and writes a check render with the nose toward the camera.

The configuration used for each shipped car is in [`sources.json`](sources.json).
