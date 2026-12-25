# Profiler & Benchmark Report

Status: implemented metrics collection and overlay; **no physical-device numbers were measured**.

## Where metrics come from

### Editor viewport (`ViewportRenderer.getStats()`)
- FPS over a 500 ms window, EMA frame time, p95 over last 180 frames, draw calls, triangles, geometries, textures, pixel ratio, effective pixel ratio (adaptive), render width/height, quality tier.
- Engine loop times; Console panel refreshes every ~750 ms; toolbar shows a compact FPS/frame/draw-call line.

### Play mode (`PlaySession.getReport()`)
`{ kind: 'nexora.benchmark', version: 1, generatedAt, summary: { durationSec, frames, avgFps, avgFrameMs, p95FrameMs, minFps }, rendering: { drawCalls, triangles, geometries, textures, pixelRatio, backend, quality, renderer, vendor }, simulation: { physicsBodies, physicsMsAvg, scriptUpdateMsAvg, scriptErrors, navQueries }, environment: { userAgent, deviceMemoryGB, hardwareConcurrency, jsHeapMB? }, events: {...} }`.
The profiler overlay displays FPS, frame ms, p95, physics ms, script ms (update/fixed), draw calls, triangles, geometries, textures, pixel ratio, JS heap (if `performance.memory` exposed), sentry state.

### Script/physics metrics
- `ScriptSystem.metrics`: calls, updateMs, fixedUpdateMs, errors (clock injectable).
- Physics step timings measured in `PlaySession` around `world.step(dt)` and averaged.

## Export

- Editor Console → **report** downloads `nexora-report-<timestamp>.json` = benchmark report from the last Play session (or a minimal editor-only report if Play wasn't run, clearly marked `source: 'editor'` vs `'play'`). No PII (UA + device hints only).
- Console → **.nexora** exports project archive (for backup/transfer).

## Benchmark protocol (to fill `RENDER_BENCHMARKS.md`)

1. Fresh launch, most recent project = `Neon Arena` (or create `Playground Arena` template).
2. Wait 10 s idle → record editor stats.
3. Enter Play → run 30–60 s loop (move, jump, collect shards) with profiler overlay on → exit → export report JSON.
4. Repeat per quality tier (`low`/`balanced`/`high`) via pause menu.
5. Note device, OS, WebView version, ambient temperature; watch thermal throttling over 10+ minutes.
6. File bug/changes with numbers; never estimate missing results.

## Honest gaps

- No long-term frame-time graph or on-device trace capture (use `chrome://inspect` DevTools).
- JS heap only where `performance.memory` exists (Chromium); WASM heap not separately reported.
- No offline report history (in-memory last report only).
