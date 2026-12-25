# Render Benchmarks

**Status: NOT TESTED on any physical device or browser GPU in this session.** No FPS, frame-time or memory numbers were fabricated or collected. The tables below are the *measurement template* to fill after running the editor/Play on real hardware.

## How to collect

1. Open the editor (web or APK), create/open the `Playground Arena` template.
2. Editor Console shows FPS / frame ms / p95 / draw calls / triangles and renderer info (backend, max texture size, GPU description). Press `report` to export `nexora-report-*.json` (best-effort browser hints, no PII).
3. Press **Play**, open the profiler overlay, run ~30 s, note tier (`low`/`balanced`/`high`), then repeat for each tier.
4. For Chromium: DevTools Performance trace + Memory. For WebView: `chrome://inspect`.

## Template

| Device / SoC | Android / WebView | Tier | Avg FPS | Frame ms (p95) | Physics ms | Script ms | Draw calls | Triangles | JS heap | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| _not measured_ | | low | | | | | | | | |
| | | balanced | | | | | | | | |
| | | high | | | | | | | | |

## What is verified locally (non-GPU)

- Unit tests (63) cover math, physics (Rapier WASM), nav/AI, scripts, archive, assets, quality tiers, undo/redo and i18n in Node/jsdom. These are **logic tests**, not rendering benchmarks.
- Production bundle sizes from `vite build`: `index` ≈ 1.05 MB minified (≈287 KB gzip); `rapier.es` ≈ 2.06 MB (≈766 KB gzip, lazy); CSS ≈ 28.6 KB (≈6.2 KB gzip). These are build outputs, not runtime performance.

## Acceptance targets (hypotheses to validate)

- 30 FPS minimum on a mid-range 2022+ Android phone at `balanced`, 60 FPS target at `low` in the demo arena.
- p95 frame time ≤ 33 ms at 30 FPS target; physics step ≤ 3 ms; scripts ≤ 1 ms for the demo.
- First interactive editor load on WebView ≤ 3 s after install; Play first-frame ≤ 1.5 s (WASM init + scene build).

If measurements miss these targets, revise `TIER_SETTINGS` in `src/engine/render/quality.ts` and record the change here — do not silently claim performance.
