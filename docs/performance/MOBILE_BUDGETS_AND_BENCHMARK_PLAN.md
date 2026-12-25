# NEXORA — Mobile Budgets and Benchmark Plan

Status: **Phase 1** — budgets are hypotheses; the protocol is defined but has **not been run**. No benchmark numbers exist yet, and none may be claimed until measured per this document.
Date: 2026-12-25

---

## 1. Scope

Defines the performance quality tiers, resource budgets (as hypotheses), the controlled demo scene, the benchmark protocol, and the reporting format. Applies to the editor APK host environment (Android WebView) and to exported Android game builds.

## 2. Quality tiers

| Tier | Intent | Behavior |
|---|---|---|
| **Low** | Usable on low/mid-range Android | Reduced render scale (e.g. 0.6–0.75 device pixel ratio), no shadows or low-res shadows, simpler materials, capped effects |
| **Balanced** | Default on mid-range | Full-resolution or slightly reduced, standard shadows, standard material quality |
| **High** | Strong devices | Full resolution, high-quality shadows, full material features |
| **Experimental** | Flagship / future features | WebGPU path, advanced effects; may be unstable; never the default |

Tier selection is automatic from the capability probe, overridable per project, and the active tier must be visible in editor stats.

## 3. Budget hypotheses (to validate, not results)

Test profile: a defined **low/mid-range Android device** (pending user's device choice; placeholder until then: device with Android 12+, mid-tier SoC, ≤8 GB RAM). All numbers below are initial hypotheses to be confirmed or revised by measurement.

| Budget | Hypothesis (Low tier) | Hypothesis (High tier) |
|---|---|---|
| Frame time (render+update) | ≤ 33 ms (30 FPS) stable | ≤ 16.6 ms (60 FPS) when thermals allow |
| Draw calls per frame | ≤ 60 | ≤ 250 |
| Triangles per frame | ≤ 150k | ≤ 1M |
| Texture memory | ≤ 128 MB | ≤ 512 MB |
| JS heap | ≤ 150 MB steady | ≤ 400 MB steady |
| WASM heap (physics, if enabled) | ≤ 64 MB | ≤ 256 MB |
| Editor cold start to project list | ≤ 10 s on target device | — |
| Editor APK size | ≤ 40 MB before project data | — |
| Physics step (Rapier, if enabled) | ≤ 5 ms for ~100 active bodies | ≤ 5 ms for ~500 active bodies |

Revocation rule: if measurement contradicts a budget, the budget changes — the measurement wins.

## 4. Controlled demo scene (benchmark fixture)

A fixed, versioned scene so all measurements are comparable:

- Ground plane + a grid of ~100 static boxes, ~20 dynamic bodies (physics on/off variants), one directional light + two point lights, one animated mesh, one camera path with known motion.
- Two variants: `scene-min` (no physics, Low-tier materials) and `scene-full` (physics + full materials).
- Rendered at each quality tier; input locked to the scripted camera path (no human variance).

## 5. Benchmark protocol

1. **Environment record (mandatory per run):** device model, Android version, WebView/Chrome version, GPU (from capability probe), renderer backend (WebGL2/WebGPU), quality tier, battery level, thermal state, background apps note.
2. **Warm-up:** run the scene 60 s before recording (let thermals and JIT settle).
3. **Measurement window:** record ≥ 120 s per configuration using an in-app stats overlay (frame time percentiles p50/p95/p99, FPS, draw calls, triangles, texture memory, JS heap, WASM heap where present). Prefer `requestAnimationFrame` timestamps plus `renderer.info`; note any limitations of WebView-accessible stats.
4. **Configurations:** each scene variant × each tier × {editor WebView host, Chrome browser, exported-APK host} where available.
5. **Repetition:** 3 runs per configuration; report all runs, not just the best.
6. **Startup test:** cold start app → project list → open demo project → play mode ready; timed 3×.
7. **Physics test:** `scene-full` with body counts scaled 100/250/500; record physics step time separately from render time.
8. **Honesty rules:** no number is published without its environment record; single-run results are labeled as such; failed/crashed runs are reported as failures, not omitted; simulator/emulator results are labeled non-device and never substitute for device results.

## 6. Reporting format

Each result set is stored as a dated markdown file under `docs/performance/results/` containing: environment record, per-configuration tables, percentiles, anomalies (thermal throttling, WebView kills), and a verdict per budget (met / not met / inconclusive) with follow-up actions.

## 7. Current status

**No benchmarks have been run.** No device is connected to this environment. The first device runs are a Phase 2+ task, blocked on: capability probe implementation, demo scene build, and a physical test device (user to confirm the target model).

## 8. Next steps

1. Implement capability probe + stats overlay (Phase 2).
2. Build `scene-min` / `scene-full` fixtures (Phase 2).
3. Run protocol on a real device; record first results with environment records.
