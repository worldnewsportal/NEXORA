# NEXORA — Phase 3 Report

Phase: 3 of 10 — Rendering pipeline, materials, mobile quality tiers
Date: 2026-12-25

## Implemented
- `src/engine/render/quality.ts` expanded: per-tier `pixelRatioScale`, `maxPixelRatio`, shadows + map size/distance, antialias, adaptive resolution, post-processing flag (reserved), fog, max particles, LOD distance, draw-call/triangle budgets; `resolveTierSettings` overrides; `tierForDevice` heuristic. Exported through SDK.
- `src/engine/render/webglAdapter.ts` + `rendererAdapter.ts`: WebGL 2 adapter, capability probe (WebGL 2 / max texture size / WebGPU detection); WebGPU selection honestly unsupported.
- `src/editor/viewport.ts`: Three.js editor viewport with `OrbitControls`, `TransformControls` gizmo, tap raycast selection, selection helper, primitive meshes + `MeshStandardMaterial` from mesh data, glTF previews via `ModelProvider` + `AnimationController`, environment (grid/rings/stars/lights/fog), tier application, adaptive resolution, FPS/EMA/p95/draw-call stats, context-loss handling, resize observer, deterministic dispose.
- `src/runtime/PlaySession.ts` renderer + neon arena environment; quality switching; renderer metrics into profiler.
- `src/runtime/templates.ts` `Neon Starter` / `Playground Arena` scenes exercising materials, transparent/emissive/wireframe toggles and lighting; `src/editor/modelProvider.ts` loads glTF from IndexedDB store.

## Verification (actual)
```
npx tsc --noEmit -p tsconfig.app.json   → 0 errors
npx eslint .                            → 0 problems
npx vitest run                          → 7 files / 63 tests passed (all phases combined)
npx vite build                          → built; main 1.05 MB (287 KB gzip), rapier chunk lazy 2.06 MB (766 KB gzip)
```
Rendering itself is **NOT TESTED on a GPU/device**; no screenshots or FPS were produced here.

## Docs
`docs/rendering/RENDERING_PIPELINE.md`, `ANDROID_PERFORMANCE_GUIDE.md`, `WEBGPU_STATUS.md`, `RENDER_BENCHMARKS.md`.

## Limitations / next
No WebGPU backend, no post-processing passes, no texture compression/LOD/instancing; benchmarks pending real device; bundle size warning from Vite (Three.js eager).
