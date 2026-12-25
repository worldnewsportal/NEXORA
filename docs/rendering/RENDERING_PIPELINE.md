# Rendering Pipeline (Phase 3)

Status: **implemented** in `src/editor/viewport.ts`, `src/engine/render/*`, `src/runtime/PlaySession.ts`. Rendering logic is not unit-tested (requires a real WebGL context); it type-checks and is bundled. **No on-device GPU measurements** were taken.

## Backend

- WebGL 2 via Three.js `WebGLRenderer` (`src/engine/render/webglAdapter.ts` for the engine adapter; the editor and Play mode each create their own renderer on their own canvas).
- `createRendererAdapter('auto')` probes WebGL 2, `MAX_TEXTURE_SIZE` and WebGPU; **WebGPU is detected and reported only** — selecting it is not implemented and falls back honestly (see `WEBGPU_STATUS.md`).
- `index.html` viewport meta uses `viewport-fit=cover`, dark theme color; Vite builds one main chunk plus lazily loaded Rapier chunk.

## Editor viewport (`ViewportRenderer`)

| Concern | Implementation |
|---|---|
| Scene graph | `world` group; per-entity `EntityRecord` (root Object3D, mesh, material, model mixer/controller, modelKey) |
| Primitives | box/sphere/torus/octahedron/cone geometries; `MeshStandardMaterial` driven by mesh component data (color, metalness, roughness, emissiveIntensity, opacity, wireframe, doubleSided) |
| Models | `ModelProvider` loads GLB/glTF bytes from IndexedDB → `parseModel` (Three `GLTFLoader.parseAsync`) → preview holder; `fitModelToSize`; `AnimationController` mixer advances clips |
| Environment | neon gradient/background, grid, rings, stars, hemisphere + directional + point lights, fog (tier-dependent) |
| Selection | tap raycast (pointerup within 9 px / 450 ms) → `onSelect`; selection `BoxHelper`; transforms mirrored from data on `sync` |
| Gizmo | Three `TransformControls` (translate/rotate/scale) attached to selected root; drag → `onEntityChanged(id,'start'|'change'|'end')`; Editor snapshots on `start`, commits on `end`; OrbitControls disabled while dragging |
| Camera | Perspective 52° FOV, OrbitControls pointer + pinch + two-finger pan; `focusSelected`, `resetCamera`, `getCameraState` |
| Quality | `setQuality(tier)` applies `TIER_SETTINGS` (pixel ratio scale/cap, shadow enable & map size, fog); shadows toggled on lights/meshes |
| Adaptive resolution | Rolling frame-time window (120 frames) lowers/raises effective pixel ratio in steps, with hysteresis; `adaptiveResolution` flag in tier |
| Stats | FPS (500 ms window), EMA frame ms, p95 over last 180 frames, draw calls, triangles, geometries, textures, pixel ratio, adaptive scale |
| Context loss | `webglcontextlost` → block render, notify Editor; `webglcontextrestored` → re-render/recover callback |
| Resize | `ResizeObserver` on canvas parent + window resize; DPR-aware size |
| React integration | React drives UI state; Three renders in the engine rAF loop. **No React re-render per animation frame** — HUD stats update every 500 ms only |

## Play mode renderer (`PlaySession`)

- Own `WebGLRenderer` (antialias, ACES tone mapping, sRGB output, PCF soft shadows) on the play canvas.
- Environment: ground slab, grid, glowing torus ring, four emissive arena walls, 300-point starfield, ambient/hemisphere/point/directional lights, optional exponential fog.
- Entities from active scene: primitive meshes (with material data) + spinners; glTF models when a `modelProvider` is supplied; physics components map to Rapier bodies and dynamic meshes are synced from body transforms each frame.
- Actors: player sphere + visor, sentry octahedron + torus ring, five rotating/pulsing gold shards.
- Quality: `setQuality` adjusts pixel ratio/shadow map/fog and stars; renderer stats feed the profiler overlay; a one-shot benchmark JSON report can be built via `session.getReport()` and exported from the editor Console (`report` button saves a JSON file).

## Frame loop & timing

- Editor: `NexoraEngine.create({ hooks: { onTick } })` → engine rAF loop calls `viewport.frame(simTime, selectedId)`; viewport keeps its own frame-time EMA for adaptive resolution and stats.
- Play: `PlaySession` owns a second `Engine` loop. Each rAF tick: metrics → fixed-step accumulator (`1/60`, max 5 steps) → script `fixedUpdate` → Rapier `step` → scripts `update(dt)` → actor sync → camera follow → render. Physics/script step times are measured around the calls.
- There is no React state update per frame; `GameOverlay` polls `session.getHud()` on a 120 ms interval.

## Mobile budgets (hypotheses → see RENDER_BENCHMARKS.md)

| Tier | DPR scale/cap | Shadows | Tris budget | Draw calls | Particles | Post FX |
|---|---|---|---|---|---|---|
| low | 0.65 / ≤1.0 | off | 150k | 60 | 120 | off |
| balanced | 0.85 / ≤1.5 | on 1024 | 500k | 150 | 300 | off |
| high | 1.0 / ≤2.0 | on 2048 | 1.0M | 250 | 600 | off |
| experimental | 1.0 / ≤2.0 | on 2048 | 2.0M | 400 | 1200 | on (flag only) |

These numbers are **budgets, not measured results**. `postProcessing` is a reserved flag; no bloom/outline pass is implemented yet.
