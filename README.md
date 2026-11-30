# Raycastle

A CPU-only software raycaster in TypeScript that turns images into 3D scenes. A floor-plan PNG
(one pixel per cell, colours defined by a legend) becomes a walkable grid world; a greyscale
heightmap plus a colour map is meant to become a fly-over landscape. Everything is arithmetic
into a pixel buffer: no WebGL, no GPU, no native modules. It runs headless in Node and in the
browser on a plain 2D canvas.

This is a starter codebase: the basic flat-wall renderer and all tooling work; the advanced
rendering features are typed, documented stubs (see "Known gaps").

## Running it

Requires Node 20 or newer.

```
npm ci
npm run build        # typecheck (tsc --noEmit)

npm run render -- --scene flat-keep --out out/keep     # camera path -> numbered PNG frames
npm run term -- --scene flat-keep                      # terminal viewer (ANSI half blocks)
npm run term -- --scene flat-keep --interactive        # walk around with WASD / arrows
npm run dev                                            # browser viewer (Vite, 2D canvas)
npm run bench -- --scene flat-keep --width 320 --height 200
npm run golden -- compare                              # check against goldens/
npm run golden -- record flat-keep                     # re-record goldens
npm run inspect -- --scene gatehouse                   # validate and summarise a scene
npm run generate                                       # rebuild everything under assets/
```

Scenes that need a stubbed feature can be viewed with the flat fallbacks via `--features none`;
the browser and terminal viewers fall back automatically and say what is missing.

## Architecture

```
src/core      framebuffer, colours, bitmaps, seeded PRNG, vector and scalar maths, errors
src/png       PNG decoder/encoder (node:zlib for inflate/deflate), CRC, filters
src/map       grid, legend, floor-plan loader (image and text), validation
src/scene     JSON scene format: description types, validating parser, loader, in-memory builder
src/camera    camera, player movement and collision, key bindings, scripted camera paths
src/render    projection, DDA raycaster, flat grid renderer, minimap, feature flags, fallbacks
              stubs: textures.ts, floorcast.ts, sprites.ts
src/world     scene runner (fixed-step simulation, path events), interactive session
              stub: doors.ts
src/terrain   heightfield helpers; stub: voxel.ts (voxel-space terrain renderer)
src/golden    image diff, golden record/compare
src/output    frame sequences, ANSI output, FPS counter
src/bench     single-core timing
src/cli       render, golden, bench, term, inspect commands
src/generate  deterministic generators for every asset (maps, textures, terrain, scenes)
src/web       browser viewer (canvas + putImageData)
src/index.ts  public API (browser-safe); src/node.ts adds the filesystem parts
assets/       generated maps, textures, terrain and scene JSON (checked in)
goldens/      golden frames for the flat scenes
```

Conventions: +x is east, +y is south, angles grow clockwise from east; the camera's right vector
is `(-sin a, cos a)`; focal length is `(width / 2) / tan(fov / 2)`; walls are one unit tall with
the eye at 0.5. The doc comments on `Camera`, `Door`, `SurfaceStyle` and each stub spell out the
exact contracts.

## Known gaps

Not implemented; each entry point throws `NotImplementedError`:

- Textured walls (`src/render/textures.ts`).
- Floor and ceiling casting (`src/render/floorcast.ts`).
- Sprites: billboards, depth sorting, per-column occlusion against the z-buffer
  (`src/render/sprites.ts`). The z-buffer is recorded but nothing reads it yet.
- Sliding doors: ray intersection, animation, collision (`src/world/doors.ts`). With the feature
  off, doors are solid door-coloured blocks.
- Voxel-space terrain renderer (`src/terrain/voxel.ts`). The fallback is a top-down map.

Also:

- There is no automated test suite.
- No goldens exist for the scenes that need stubbed features.
- The PNG decoder rejects interlaced and 16-bit images.
- The browser viewer has only been type-checked, not exercised in a browser.

## Licence

MIT, see `LICENSE`.
