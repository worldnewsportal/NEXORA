# NEXORA — Initial Technical Decisions

Status: **Phase 1** — decisions are made at the planning level; none are validated by implementation yet.
Date: 2026-12-25

---

## 1. Scope

Records the binding initial technical decisions for NEXORA, with rationale, alternatives, and change policy. These apply to all later phases. Changing any of them requires documenting evidence, trade-offs, and migration cost in a new decision record.

## 2. Decision record

### D1 — Language: TypeScript everywhere
**Decision:** TypeScript is the single primary language for engine, editor, SDK, build orchestration, and game scripting. Game creators write TypeScript through the NEXORA SDK.
**Rationale:** One language across the whole stack reduces tooling and hiring complexity; matches the web runtime; gives static types for the editor and SDK.
**Alternatives rejected:** Custom "NEXORA Script" (rejected by product decision — no custom language/compiler in initial scope); JavaScript as a second authoring language (it is the compiled output of the TS toolchain, not an authoring language); Rust (optional only, and only if profiling proves a bottleneck worth the build/debug complexity); C++/C#/Lua/Python/Kotlin/Swift/Java (no platform requirement justifies them; platform-native code only behind narrow adapters when unavoidable).
**Change policy:** A custom language may be reconsidered only via a separately approved future proposal after demonstrated need.

### D2 — Rendering foundation: Three.js, WebGL 2 baseline, WebGPU optional
**Decision:** Three.js is the rendering foundation. WebGL 2 is the compatibility baseline. WebGPU is an optional, capability-detected backend — never an unconditional requirement.
**Rationale:** WebGPU is still not on by default in Android/iOS WebViews and has staged, GPU-dependent rollout on Android Chrome (see research doc §3). WebGL 2 is near-universal. `WebGPURenderer`'s built-in WebGL 2 fallback keeps one code path viable.
**Alternatives rejected:** WebGPU-only rendering (availability); Babylon.js or a custom renderer (no advantage over Three.js for this scope; Three.js ecosystem and TSL align with the language policy).
**Validation needed:** per-device capability probes on real hardware.

### D3 — Shading: TSL preferred, WGSL/GLSL are backend outputs
**Decision:** TSL (Three Shading Language) is the preferred shader/material authoring abstraction where supported. WGSL and GLSL are backend outputs of Three.js, not authoring languages creators must write.
**Rationale:** TSL is TypeScript-flavored (fits D1) and compiles to both WGSL and GLSL 300 es, so one material source targets both backends (research doc §2).
**Constraint:** engine code must avoid `onBeforeCompile`/GLSL-string customization because it breaks the WebGPU path.

### D4 — Editor UI: React + TypeScript, touch-first
**Decision:** React is used for the editor UI (the existing starter is React 18 + Vite + Tailwind + lucide-react).
**Rationale:** Repository already has it; component model suits panel/inspector UIs; material benefit justifies it per the platform strategy. The editor bundle is kept strictly separate from the exported game runtime — React ships in the editor, not in exported games.
**Constraint:** touch-first design (portrait/landscape, virtual keyboard, safe areas, interruption recovery); mouse/keyboard as enhancement.

### D5 — Physics: Rapier 3D (WASM), lazy-loaded and optional
**Decision:** Rapier 3D is the leading candidate for the physics engine, integrated as an opt-in component behind a stable adapter interface.
**Rationale:** Strongest maintained WASM option (CCD, determinism, character/vehicle controllers); no GC pauses (research doc §4).
**Constraints:** lazy-load only (its size — up to ~1.65 MB gzip for the compat build — must never sit in the editor's or a simple game's critical path); mobile frame-time/memory must be measured in Phase 2+ benchmarks before this is called confirmed. If profiling fails, the adapter allows swapping (e.g., to a lighter JS solver).

### D6 — Android packaging: Capacitor native shell
**Decision:** Capacitor packages both the editor APK and exported Android game builds (debug APK / release AAB via Gradle/Android tooling). Signing secrets stay outside source control.
**Rationale:** Mature, maintained, provides the needed bridge plugins (status bar/safe areas, orientation, splash, file access); system WebView is GPU-accelerated Chromium (research doc §5).
**Honest framing (binding):** Capacitor is a native application shell hosting web technologies. It does **not** make Three.js a native renderer and does not guarantee native-engine performance. Editor APK and exported game APKs are distinct artifacts and distinct build pipelines.
**Validation needed:** real-device verification of WebView WebGL, file access, memory pressure, lifecycle.

### D7 — iOS: Apple toolchain required, never built from a phone
**Decision:** iOS game export uses Apple's supported toolchain (macOS/Xcode, signing identities, provisioning) or a suitable CI runner. No IPA is ever claimed as built/signed without verification. The editor itself does not ship on iOS initially.
**Rationale:** Apple's build/signing toolchain is a hard external requirement; promising IPA generation from Android would be false.

### D8 — Data: versioned project format, deterministic serialization, migrations
**Decision:** Projects are stored as versioned documents with deterministic serialization and an explicit migration path.
**Rationale:** Interruption recovery (mobile), future-proofing, diffability, and safe evolution of the format across engine versions.
**Storage detail (initial):** local-first storage on the device (IndexedDB-family in the web runtime; app storage via the Capacitor bridge in the APK). No cloud dependency for core editing. Optional Supabase sync may come later and must remain optional.

### D9 — Project/module separation (binding architecture guardrail)
**Decision:** Keep four things separate: (1) editor application bundle, (2) editor services, (3) shared engine tooling/runtime, (4) exported game runtime bundles. Never mix editor code into exported games.
**Rationale:** Exported games must not carry editor weight; the editor APK must not be confused with a game APK.

### D10 — No untrusted code execution
**Decision:** The engine will not execute arbitrary runtime code from untrusted projects. The scripting story is TypeScript compiled by the NEXORA build pipeline within a defined SDK surface.
**Rationale:** Security boundary stated in Phase 1; detailed sandboxing design is future work (tracked in the risk register).

## 3. Support matrices (initial, desktop-research only)

Status values: `expected` = expected from cited sources, **not yet device-verified**.

### Browser (game export: Web)
| Environment | WebGL 2 | WebGPU (default) |
|---|---|---|
| Chrome/Edge desktop (recent) | expected | expected |
| Firefox desktop (Windows 141+) | expected | expected (Windows/Apple-silicon only) |
| Safari (macOS / iOS 26+) | expected | expected |
| Chrome Android 12+ (Qualcomm/ARM) | expected | expected, GPU-staged |
| Firefox Android | expected | not expected yet |

### Android WebView (editor APK + exported Android games)
| Capability | Status |
|---|---|
| WebGL 2 hardware-accelerated | expected (must verify per device) |
| WebGPU on by default | not expected yet (shipping only around Chromium 145–146, staged) |
| File access via content URIs | expected via Capacitor bridge (verify) |
| Background/lifecycle interruption handling | expected via Capacitor plugins (verify) |

### iOS (game export only, no editor initially)
| Capability | Status |
|---|---|
| WebGL 2 in WKWebView | expected (verify) |
| WebGPU in WKWebView | not expected by default; Safari 26+ only |
| IPA build/sign | requires macOS/Xcode or CI — never from a phone |

## 4. Known unknowns

See research doc §8 and the risk register. The largest: real-device rendering capability and performance in Android WebView.

## 5. Next steps

Phase 2 (Prompt 02): implement the capability-probe module, project-format skeleton, and the controlled demo scene; begin device validation per `docs/performance/MOBILE_BUDGETS_AND_BENCHMARK_PLAN.md`.
