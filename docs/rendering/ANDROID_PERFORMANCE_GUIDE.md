# Android Performance Guide (for NEXORA games & the editor)

Status: guidance only. **No profiling has been done on a physical Android device in this session** (Termux has no Android SDK/adb here). Treat every number below as a target to measure, not a result.

## Practical rules for mobile WebView/WebGL 2

1. **Start at `low` or `balanced`**; the editor defaults to `tierForDevice(maxTextureSize, webgpu, deviceMemoryGB)`: small max texture (<4096) or ≤4 GB RAM → `low`; WebGPU + ≥8 GB or unknown → `high`; otherwise `balanced`. Override in Settings.
2. **Pixel ratio is the biggest lever.** `low` renders at 0.65× device pixel ratio (capped at 1.0). On a 1080p phone that is ~1.2M fragments instead of ~2.7M. Adaptive resolution in the viewport steps effective ratio down when 120-frame frame times exceed budget and back up with hysteresis.
3. **Shadows are optional.** `low` disables them entirely. When enabled keep shadow map ≤1024 on mid devices; limit shadow-casting objects.
4. **Avoid per-frame allocations.** Follow the existing patterns: reuse vectors/materials, mutate transforms in place, don't create closures in loops. Do not call React `setState` from rAF (the editor updates stats every 500 ms; Play HUD every 120 ms).
5. **Clamp delta and fixed-step.** Engine clamps `maxDelta`, Play uses a fixed 1/60 step with at most 5 substeps and drops accumulator overflow; this prevents spiral-of-death after tab switches or thermal stalls.
6. **Pause when hidden.** Editor engine has `pauseOnHidden`; Play overlay pauses on `visibilitychange`. Always release audio/RAF when leaving play mode (editor disposes the session).
7. **Assets are memory-heavy.** glTF textures are decoded by GLTFLoader into GPU memory and never compressed (no KTX2/Basis pipeline yet). Recommend models < 5 MB and textures ≤ 1024² for mid phones; the asset store allows up to 40 MB per file but that is a safety limit, not a performance target.
8. **Physics cost scales with bodies.** Rapier WASM is fast but each dynamic body/collider costs; the arena demo uses 3 crates + player + 5 static sensors/walls ≈ tens of bodies. Avoid hundreds of dynamic props on low-end phones.
9. **Script cost is tiny** when scripts do simple math; `ScriptSystem` exposes `metrics.updateMs/fixedUpdateMs` shown in the profiler overlay. Watch for script errors: 5 errors disable that script (error isolation).
10. **Offline cache**: production web builds register a service worker caching the app shell and hashed assets. Inside the Android WebView assets are local, so first launch is instant after install; no network dependency.

## How to profile on a real device

- Editor Console panel: live FPS, frame ms, p95, draw calls, triangles, geometries, textures, pixel ratio (and engine state).
- Play mode: tap the activity icon to toggle the profiler overlay; switch quality tiers mid-pause to compare FPS/frame ms. The Console `report` button downloads a `nexora.benchmark` JSON with browser/UA/device hints (no personal data).
- Chrome desktop: connect phone via USB → `chrome://inspect` → DevTools Performance/Memory (WASM Rapier shows under wasm).
- Record results in `RENDER_BENCHMARKS.md` with device, SoC, Android/WebView version, tier, FPS, frame ms, p95.

## Known perf caveats in this build

- The web JS bundle is ~1.05 MB minified (287 KB gzip) because Three.js is included eagerly; the Rapier chunk (~2.06 MB, 766 KB gzip) loads lazily on entering Play mode. First Play entry has a noticeable WASM init pause on slow devices (covered by the loading overlay).
- Editor uses **two** WebGL contexts when Play starts (editor canvas + play canvas) though the editor engine loop is paused. On very low-memory WebViews this could pressure GPU memory; exiting Play disposes the play renderer.
- No texture compression, no instancing, no LOD switching (only a `lodDistance` config field), no frustum-culling tuning beyond Three defaults.
