# NEXORA — Technology Evaluation

Status: **Phase 1 research document** — desktop research with cited sources. Nothing here has been validated on real devices yet; that is the benchmark protocol's job.
Research date: 2026-12-25 (all links accessed this date unless noted)

---

## 1. Scope

Compares the candidate technologies behind NEXORA's key decisions: Three.js renderer strategy, Android/WebView graphics reality, physics, packaging, and asset pipeline. Each section states findings, alternatives, and the implication for NEXORA.

## 2. Three.js: WebGLRenderer vs WebGPURenderer

**Findings**

- Three.js ships two renderers: the classic `WebGLRenderer` (entry point `three`) and `WebGPURenderer` (entry point `three/webgpu`), which uses WebGPU when available and automatically falls back to a WebGL 2 backend ([Tutorials Center — Three.js WebGPU, TSL and Vite Setup](https://tutorialscenter.com/threejs/webgpu-tsl-and-build-tools)).
- The official Three.js documentation still labels `WebGPURenderer` experimental; feature coverage, output, and performance must be validated per scene ([community migration guide summarizing official docs](https://jvinhit.github.io/blog/threejs-25-webgpu-tsl-migration-strategy); [threejs-game-studio reference notes](https://github.com/chrislaupama/threejs-game-studio/blob/main/references/webgpu.md)).
- `WebGPURenderer`'s fallback is not a free pass: custom `ShaderMaterial`/`RawShaderMaterial`/`onBeforeCompile` GLSL and `EffectComposer` passes do **not** run on the WebGPU path; the equivalent path is NodeMaterial + TSL ([threejs-skills: WebGPURenderer vs WebGLRenderer](https://threejs-skills.com/compare/webgpurenderer-vs-webglrenderer); [TSL vs GLSL](https://threejs-skills.com/compare/threejs-tsl-vs-glsl)).
- TSL (Three Shading Language) expresses shaders as composable TypeScript node graphs and compiles to WGSL on WebGPU or GLSL 300 es on WebGL2, preserving PBR/shadow/fog compatibility ([GREEN LOGIC STUDIO: WebGL2 vs WebGPU in Three.js](https://greenlogicstudio.co.uk/core-technologies/three-js/webgl2-vs-webgpu-threejs-compute-shaders-migration)).
- Speed is **not** guaranteed on either side: as of r176 (May 2025), `WebGLRenderer` can be faster than `WebGPURenderer` in some scenes ([wpdean: What Is Three.js?](https://wpdean.com/what-is-threejs), citing ics.media).

**Implication for NEXORA**

- WebGL 2 (via `WebGLRenderer` or `WebGPURenderer`'s WebGL2 backend) is the compatibility baseline. WebGPU is a capability-based optional backend, never a requirement.
- **TSL is the right fit for NEXORA's language policy**: materials/shaders authored in TypeScript-style node code, dual-compiling to both backends. Avoid `onBeforeCompile`-style GLSL patches in engine code because they would lock NEXORA to the WebGL backend.
- Decision is recorded in `docs/architecture/INITIAL_TECHNICAL_DECISIONS.md`.

## 3. Android browser / WebView graphics reality

**Findings**

- Chrome on Android enables WebGPU from Chrome 121 for Android 12+ on Qualcomm and ARM GPUs; coverage is rollout- and GPU-dependent (e.g., Samsung Xclipse and other GPUs had staged rollouts), and some combinations are not enabled by default ([Cinevva support-matrix summary, checked 2026-11-08](https://app.cinevva.com/zh-CN/guides/webgl-webgpu-not-supported-fix); [LambdaTest WebGPU support page](https://www.lambdatest.com/web-technologies/webgpu)).
- Firefox has **no** stable WebGPU on Android yet (Windows 141+, Apple-silicon macOS only so far) ([Lenobot: WebGPU in 2026](https://www.bigchefrecipes.com/en/blog/webgpu-premiers-cas-usage-business-2026)).
- **Android WebView and iOS WKWebView do not ship WebGPU on by default**, so hybrid apps must fall back to WebGL ([LambdaTest known issues](https://www.lambdatest.com/web-technologies/webgpu)). Chromium is only now shipping WebGPU to WebView (compatibility-mode / feature work shipping around Chrome 145–146) ([Chromium blink-dev intents](https://groups.google.com/a/chromium.org/g/blink-dev/c/N3RlLGCOTJ4)); WebView apps can also disable web graphics entirely via `setWebGraphicsEnabled()` in AndroidX WebKit ([Chrome 157–160 blog](https://developer.chrome.com/blog/new-in-webgpu-157-160)).
- A WebGPU "compatibility mode" on OpenGL ES 3.1 is expanding reach to older devices (shipping around Chrome 146 on Android/WebView) ([Chrome 146 blog](https://developer.chrome.com/blog/new-in-webgpu-146)).

**Implication for NEXORA**

- Capability detection at runtime (not user-agent strings); record backend, adapter, and limits; graceful fallback to WebGL 2.
- For the **editor APK**, assume WebGL 2 in WebView as the working baseline; treat WebGPU-in-WebView as an experiment to validate per-device.
- Verified support matrices (browser / Android / iOS) belong in `docs/planning/REQUIREMENTS.md` and will be updated once real devices are tested.

## 4. Physics: Rapier 3D (WASM) vs alternatives

**Findings**

- Rapier is a Rust physics engine compiled to WebAssembly: no GC pauses, cache-friendly data layout, and one JS↔WASM boundary crossing per `world.step()` ([AniLog: World-Building with WASM](https://blog.anirudha.dev/world-building-with-wasm)).
- Size cost is real: raw Rapier 3D WASM ≈ 3.08 MB (1.17 MB gzip); the `rapier3d-compat` package (WASM base64-inlined) ≈ 4.34 MB (1.65 MB gzip) — roughly 4× the compressed size of Three.js core ([Terry L's Blog: Ragdoll Physics with Rapier](https://terryl.in/en/blog/three-js-ragdoll)). Community comparison tables put Rapier ~180 KB gzip (modular build) up to ~1.4 MB raw depending on the build ([mysimulator comparison](https://www.mysimulator.uk/content/references/physics-engines-comparison.html); [Cinevva physics comparison](https://app.cinevva.com/tutorials/game-physics-libraries)).
- Rapier is the strongest 3D option for web games in 2025–2026 (WASM + SIMD, CCD, deterministic replay, built-in character/vehicle controllers); alternatives: `cannon-es` (pure JS, ~55 KB gzip, slower on many bodies), Ammo.js/Jolt (WASM, larger), Oimo.js (small, simple) ([Cinevva comparison](https://app.cinevva.com/tutorials/game-physics-libraries); [cosmiclearn comparison](https://www.cosmiclearn.com/threejs/physics-rapier-cannon.php)).
- WASM physics uses measurably less memory than JS physics in comparable workloads (e.g., 12.6 MB vs 16.2 MB for a 1000-body task) and runs ~1.5× faster ([your-homepage WASM vs JS benchmarks](https://your-homepage.com/wasm-vs-js-performance-which-is-faster-for-web-apps-and-games-in-2025)) — third-party micro-benchmarks, to be treated as indicative only.
- Mobile-specific risks: WASM linear memory adds to an already constrained WebView memory budget; debug builds of Rapier are much larger; async init required.

**Implication for NEXORA**

- Rapier 3D is the leading candidate, but it must be **lazy-loaded and optional** (physics as a component that games opt into), never in the editor's or a simple game's critical path.
- Measured mobile CPU/memory numbers are a Phase 2+ benchmark task. Until then, "Rapier is fine on mobile" is a **hypothesis**, not a fact.
- Keep the physics interface behind a stable adapter so an alternative can be swapped if profiling fails.

## 5. Android packaging: Capacitor vs alternatives

**Findings**

- Capacitor wraps a web app in a native Android/iOS application shell using the system WebView (Chromium on Android, WKWebView on iOS) and provides a native bridge for device APIs; ~2–5 MB wrapper overhead ([Tauri vs Capacitor vs Electron for Games](https://www.abratabia.com/native-wrappers/tauri-vs-capacitor.php)).
- The Android WebView is the same Chromium engine with GPU acceleration, so a WebGL game can run at similar speeds inside an APK as in Chrome on the same phone — with tuning (resolution caps, atlasing, avoiding per-frame allocations, pausing when hidden) ([htmltoapp: 60 FPS in a WebView](https://www.htmltoapp.net/learn/html5-game-performance-android)).
- Known WebView risks: hardware acceleration can be throttled or need explicit configuration; memory ceilings are lower than native apps; GC behavior less predictable; GPU memory pressure can kill the process ([salivity: WebGL hardware acceleration in Capacitor](https://salivity.github.io/gpu.js/article/web-gl-hardware-acceleration-in-capacitor-for-gpu-js); [AIRI devlog on Capacitor/Three.js constraints](https://airi.moeru.ai/docs/en/blog/DevLog-2026.03.23)).
- Capacitor supports the game-specific plumbing NEXORA needs: status bar/safe areas, screen orientation, splash screen lifecycle, and native file access via plugins ([generalistprogrammer: Deploy Phaser game with Capacitor](https://generalistprogrammer.com/tutorials/deploy-phaser-game-mobile-capacitor)).
- Heavy 3D in a WebView has real limits; opinion pieces argue native engines win for demanding 3D ([dev.to: Unity WebGL stalls when packed into an Android app](https://dev.to/selvi_8c5a58ec9c0f1eacac3/why-your-unity-webgl-or-godot-web-game-stalls-when-you-pack-it-into-an-android-app-30dd)) — consistent with NEXORA's no-AAA-parity stance.
- Alternatives: Cordova (older, less maintained), TWA/PWA (no full native file/lifecycle control needed for an editor), Tauri mobile (younger ecosystem), full-native host (max control, Kotlin required — against the language policy unless unavoidable, and higher maintenance).

**Implication for NEXORA**

- **Capacitor is the initial packaging route** for both the editor APK and exported Android games — described always as a native app shell hosting web technologies, never as native rendering.
- Editor-grade file access (content URIs, storage permissions, lifecycle) must be validated on a real device before the editor APK is claimed to work. Unverified until then.

## 6. Asset pipeline: glTF/GLB and texture compression

**Findings**

- glTF 2.0 / GLB is the standard web 3D interchange format and loads in Three.js via `GLTFLoader`, including Draco, Meshopt, KTX2, animations, and morph targets; GLB materials convert to NodeMaterials automatically on the WebGPU path ([Mint migration guide](https://docs.mint.gg/guides/threejs-webgpu-tsl-three-shading-language-nodes-and-glb-migration-guide)).
- Official format reference: [Khronos glTF](https://www.khronos.org/gltf/). Three.js loaders documentation: [threejs.org/docs GLTFLoader](https://threejs.org/docs/#examples/en/loaders/GLTFLoader).
- Mobile-friendly texture compression: KTX2/Basis Universal compressed textures are the web-standard route (GPU-native formats without per-device re-encoding). This must be validated in the WebView environment on device — **unverified**.

**Implication for NEXORA**

- glTF/GLB is the primary 3D interchange format; KTX2 compressed textures are the preferred path where supported, with plain formats as fallback.
- Asset import on Android goes through the platform file picker / content URIs; import pipeline design must handle interrupted imports.

## 7. Alternatives considered and rejected (summary)

| Option | Why not (initial) |
|---|---|
| WebGPU-only rendering | Not available by default in WebView; rollout gaps on Android GPUs. Contradicts compatibility goal. |
| `onBeforeCompile` GLSL customization as engine pattern | Locks engine to WebGL backend; TSL covers the same need portably. |
| cannon-es as default physics | Slower at scale; fine as a lightweight fallback candidate only if profiling demands it. |
| Cordova / TWA / Tauri mobile | Older/less maintained, insufficient native control, or immature ecosystem vs Capacitor. |
| Full-native Kotlin editor host | Against TypeScript language policy; far higher maintenance; unjustified before profiling evidence. |
| Custom "NEXORA Script" language | Explicitly rejected by product decision; TypeScript via SDK only. |

## 8. Known unknowns

- Actual WebGPU availability/limits in the specific WebView the editor ships with, per test device.
- Rapier's real frame-time and memory cost on a low/mid-range Android phone (protocol defined; not yet run).
- Whether KTX2 texture upload works smoothly in Android WebView (needs device validation).
- On-device Android game export feasibility (Gradle within phone limits) — investigated in a later phase with an honest remote-build fallback.

## 9. Next steps

1. Lock renderer/material strategy in `INITIAL_TECHNICAL_DECISIONS.md`.
2. Define capability-detection module requirements in `REQUIREMENTS.md`.
3. Phase 2+: implement capability probe + demo scene and run the benchmark protocol from `MOBILE_BUDGETS_AND_BENCHMARK_PLAN.md`.
