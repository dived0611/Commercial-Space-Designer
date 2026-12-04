# CLAUDE.md

Forma: a local-first, browser-based commercial interior designer (React 19 + TypeScript + SVG plan + Three.js 3D). README.md is the user-facing spec. Read it before changing behaviour, and keep it accurate when you change behaviour.

## Commands

```sh
npm start            # dev server, http://localhost:5185
npm test             # vitest: src/*.test.ts
npm run build        # tsc -b && vite build (this is also the type check)
npm run verify:browser   # end-to-end Playwright run against a running app (FORMA_URL to override)
```

`verify:browser` needs Playwright's Chromium (`npx playwright install chromium`). If it is not installed, use `chromium.launch({ channel: "msedge" })` in a throwaway script outside the repo for quick checks instead of downloading.

## Hard rules (product promises from README)

- **No backend, API keys, or network assets.** Everything runs offline after `npm install`. Do not add fetches to external services, CDNs, fonts, or textures. Anything AI-powered must be optional and off by default.
- **Units:** model lengths are meters at full precision. Plan X is right, Y is down; Three.js maps plan `(x, y)` → `(x, height, z = y)`. Rotations are in degrees.
- **Money is integer cents.** Round once per category (half-up). Never invent costs (labor, tax, MEP).
- **Invalid states never replace the model.** Every design edit goes through `checked()` / `validateDesign()` in `model.ts`. Imports are validated before touching history or autosave.
- **Undo:** committed edits go through `change(d, true)` → `historyCommit`. Drags preview with `change(d, false)` and commit once on pointer-up.

## Architecture

- `src/model.ts`: rendering-independent core: types (`Design`, `Project`, …), validation, room detection, wall unions, collision, quantities, SVG/CSV/JSON export, history. Keep it free of DOM/React/Three.
- `src/Plan.tsx`: SVG plan editor. `Tool` union, pointer handlers (`down`/`move`/`up` with a single `drag` ref), snapping.
- `src/Scene3D.tsx`: Three.js scene, procedural furniture, GLB loading, walkthrough, PNG capture.
- `src/App.tsx`: owns history/project state, the toolbar, inspectors, modals, uploads, and persistence.
- `src/catalog.ts`: built-in catalog/materials and the mutable `CUSTOM_CATALOG` / `CUSTOM_MATERIALS` globals for user uploads. `model.ts` sees custom items through these globals, so App keeps its React state and the globals in sync.
- `src/underlay.ts`: plan image underlay (type, calibration math, downscale, storage).
- `src/library.ts`: the project library (every project on this device): open/save/add/duplicate/delete, legacy `forma-project` migration. App autosaves through `saveProject`.
- `src/align.ts`: align/distribute selected furniture and lamps (rotated footprints); App's multi-selection panel calls it.
- `src/sun.ts`: `sunAt(hour)` gives sun direction, colours and sky for `lighting.sunHour`; Scene3D applies it in `rebuild()`.
- `src/elevation.ts`: one wall seen straight on (`wallElevation`: openings, furniture within `REACH`, wall lamps; `elevationSVG`). Pure; App shows it in the `elevation` modal.
- `src/walls.ts`: 3D wall views. `wallFacings` (which walls are outside and which way they face) and `ghostWalls` (which walls are see-through for a camera). Scene3D re-tags wall-union triangles (solid finish or its ghost twin) only when that set changes.
- `src/seats.ts`: seats per catalog item (`seatsOf`), per room and per design; plan labels, the space panel and the client sheet read it.
- `src/stairs.ts`: every stair type as one local description (`stairSteps`, `stairHeightAt`, `stairOutline`, `stairPath`); 3D, plan symbol, floor opening and walking all read it. Add a stair type there, not in the renderers.

### Wall geometry (straight or curved)

A wall's optional `bulge` makes it a circular arc. Never assume a wall is the segment `a -> b`: use `wallLength`, `wallPointAt`, `wallProject` (nearest point, arc-length `t`, distance), `wallPolyline`, `wallBand` (outline between two arc lengths), `wallPieces` (convex pieces for SAT collisions), `wallNodes` (graph vertices on a wall; T-junctions are straight-only) and `wallPath` (SVG). Room outlines include curve points, so label positions use `polygonCentroid`, not a vertex average.

### Floors (level views)

A `Design`'s top-level geometry is the **ground floor**; `design.levels` holds the floors above. The app never edits floors directly: `levelView(d, id)` returns a plain single-floor `Design` (that floor's geometry + the shared finishes/rates/lighting/views) and `withLevel(base, id, view)` writes it back. So every single-floor function (`detectRooms`, `checked`, `quantities`, collisions, Plan, Scene3D) works per floor unchanged.

- In App, `design` is the edited floor's view, `base`/`fullDesign` the whole alternative. `change()` writes back with `withLevel`. Use `designQuantities(fullDesign)` (all floors) for totals and `exportCSV`.
- Views are memoized (`floors` in App); Scene3D rebuilds on identity change, so never pass a freshly built view as a prop.
- New per-floor data goes in `LevelGeometry` + `geometryOf()`; new shared data stays top-level.

### Browser-local data that is *not* in the project file

These live in their own localStorage keys so large data URLs do not bloat autosave/history. They are not in JSON export or undo:

| Key                    | What                                   |
| ---------------------- | -------------------------------------- |
| `forma-library`        | project library index (`library.ts`): current id + entries |
| `forma-project:<id>`   | each saved project (the real documents) |
| `forma-thumb:<id>`     | small JPEG of a project's 3D view       |
| `forma-custom-catalog` | uploaded GLB catalog items             |
| `forma-custom-materials` | uploaded texture finishes            |
| `forma-underlay`       | plan image underlay (one per browser)  |
| `forma-wall-view`      | 3D wall view: auto/inner/ghost/low/full (`walls.ts`) |

Follow this pattern for new reference or asset data. Only put something in `Design` if it should be exported, validated, and undoable, and then extend `validateProject` and the tests too.

## Conventions

- Put pure logic in a small module with a `*.test.ts` next to it (see `underlay.ts`). Leave UI wiring in App/Plan.
- Plan SVG draw order matters: grid → room floors (opaque) → underlay image → walls → openings → furniture → lights → labels → tool overlays. Anything that must stay visible inside rooms goes after the room floors.
- New plan tools: add to the `Tool` union, handle in `down`/`move`, reset per-tool state in the `[p.tool]` effect, add a `.plan-host.tool-<id>` cursor and a `tool-instruction` string in App.
- Icons come from `lucide-react`. Styling is plain CSS in `styles.css`. Match the existing muted greens and small type, and add a `@media (max-width: 720px)` rule for floating panels.
- The global keyboard handler in App ignores events from `input, textarea, select`.

## Before finishing a change

1. `npm test` and `npm run build` pass.
2. Exercise the feature in a real browser and look at a screenshot. Layering and visibility bugs do not show up in unit tests.
3. Update README.md (workflow, controls, persistence, limits) if the behaviour changed.

## Roadmap (agreed next steps)

1. ~~Plan image underlay + scale calibration~~ (done)
   - ~~Per-room floor finishes and pricing~~ (done)
   - ~~Multiple floors~~ (done; towers: `repeatLevel`, up to 60 floors, `above` shells + `onPickLevel` in Scene3D, `floorOpenings` = stairs + lifts)
   - ~~Stairs + floor openings~~ (done: `stair` catalog item; `stairOpenings()` cuts the slab above in Scene3D and is drawn in the upper plan's ghost; walking up/down stairs: `stairAt()` + `canWalk(..., below)` in model, floor switch via Scene3D `onLevelChange`; the orbit camera follows floor switches)
2. ~~Persistent dimension annotations and a measure tool on the plan~~ (done: `Design.dimensions` per floor, `dimension` tool)
3. ~~DXF export~~ (done: `dxf.ts`, `exportDXF`; layers per floor, walls/openings/furniture/rooms/dimensions, metres, Y-flipped)
4. ~~Elevation views~~ (done: `elevation.ts`, `wallElevation` + `elevationSVG`, opened from the wall inspector; sections still to do)
5. Printable PDF sheet (plan + title block + render + cost summary)
6. ~~Seat count / occupancy density per room~~ (done: `seats.ts`)
