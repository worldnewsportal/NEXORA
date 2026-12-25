# NEXORA — Requirements (Phase 1)

Status: **Phase 1** — defines what will be built and verified; nothing here is implemented yet.
Date: 2026-12-25

---

## 1. Scope

Functional and non-functional requirements for the initial versions of NEXORA, including personas, workflows, accessibility/touch rules, offline behavior, and verified-vs-expected platform support. Derived from `PRODUCT_VISION.md` and `TECHNOLOGY_EVALUATION.md`.

Requirement IDs are stable and referenced by the roadmap and risk register.

## 2. Personas

- **P1 Phone-only developer (primary).** Authors games entirely on an Android phone. No PC, mouse, or keyboard. Needs complete touch workflows, interruption recovery, offline editing.
- **P2 Web-first developer.** Uses a desktop browser; mouse/keyboard. Same project format and SDK.
- **P3 Small-team creator.** Prototypes in the editor, exports Web/Android builds for players/testers.

## 3. Functional requirements — Editor (Android APK, mandatory initial host)

| ID | Requirement |
|---|---|
| E-01 | Create, open, save, rename, delete projects locally on device; offline-first, no account required. |
| E-02 | Autosave plus interruption recovery: editor restores last good state after process death/crash. |
| E-03 | Import assets (glTF/GLB primary; images) via Android file picker / content URIs; organize into project folders. |
| E-04 | Browse and preview assets (3D preview for models, image preview for textures). |
| E-05 | Create and edit 3D scenes: add/remove/reorder entities; hierarchy view. |
| E-06 | Entity components: transform (position/rotation/scale) plus core components (mesh, camera, light); edit properties via touch inspector. |
| E-07 | Touch gizmos: select, move, rotate, scale objects by direct manipulation, with undo/redo. |
| E-08 | Create, edit, and attach TypeScript game scripts using the NEXORA SDK; syntax-aware code editor usable with a virtual keyboard. |
| E-09 | Local play mode: run, pause, stop, and inspect (logs, errors, basic stats) without leaving the app or needing network. |
| E-10 | View engine/editor logs and script errors in-app; clear error surfaces with line references. |
| E-11 | Initiate build/export workflows: Web build; Android debug APK; AAB for store distribution (via documented build path, local or remote fallback as honestly labeled). |
| E-12 | Works in portrait and landscape; respects system bars/safe areas; virtual keyboard never covers the active input field. |
| E-13 | Storage permissions handled through standard Android flows; project data survives app updates. |

## 4. Functional requirements — Engine / runtime (shared)

| ID | Requirement |
|---|---|
| R-01 | Versioned project format with deterministic serialization and forward migration on version bump. |
| R-02 | Scene graph with entities, transforms, hierarchy; mesh, camera, light, audio, and input components. |
| R-03 | glTF/GLB import pipeline with validation and actionable import errors. |
| R-04 | Material system authored via TSL where supported; no GLSL-string customization in engine code. |
| R-05 | Renderer abstraction: WebGL 2 baseline; WebGPU optional behind capability detection with recorded fallback behavior. |
| R-06 | Physics (opt-in component, lazy-loaded): Rapier 3D behind a stable adapter interface. |
| R-07 | TypeScript scripting SDK: lifecycle events (start/update), input, entity/property access; compiled by the NEXORA build pipeline. |
| R-08 | Play mode runtime is the same runtime shipped in exported games (one runtime, two hosts). |
| R-09 | Capability detection module reporting renderer backend, adapter, limits, and unsupported features. |

## 5. Functional requirements — Export targets

| ID | Requirement |
|---|---|
| X-01 | **Web:** standard production web build of a game project. |
| X-02 | **Android:** debug APK and release AAB workflows via a reproducible Gradle/Android pipeline; Capacitor shell; secrets outside source control. |
| X-03 | **Android on-phone export:** investigated only as far as the local toolchain/storage/memory genuinely permit; if a step cannot run locally, a documented remote CI fallback is provided and explicitly labeled remote, never as local. |
| X-04 | **iOS:** Xcode project/archive/signing workflow for use on macOS or suitable CI; IPA only when the Apple toolchain and signing are actually available. Never claimed from a phone. |
| X-05 | Every build output reports exact tool versions, commands, artifacts, warnings, and blockers (reproducible builds). |

## 6. Non-functional requirements

| ID | Requirement |
|---|---|
| N-01 | **Offline-first:** core editing, saving, and local preview work with no network after installation. |
| N-02 | **Touch-first UX:** all editor actions completable by touch; targets sized for fingers; mouse/keyboard enhancements optional. |
| N-03 | **Startup:** editor usable (project list) within seconds on target devices; budget in the performance doc. |
| N-04 | **Performance:** budgets as hypotheses — see `docs/performance/MOBILE_BUDGETS_AND_BENCHMARK_PLAN.md`; 30 FPS stable on defined low/mid-range Android profile, 60 FPS aspirational on stronger devices. |
| N-05 | **Reliability:** no data loss on process death; autosave cadence defined with the project-format design. |
| N-06 | **Security:** no arbitrary runtime code execution from untrusted projects; least-privilege storage access. |
| N-07 | **Separation:** editor bundle, editor services, shared engine tooling, and exported game runtime remain separate artifacts (no editor code in game builds). |
| N-08 | **Tooling:** automated tests, static analysis, reproducible builds, CI from the first implementation phase onward. |

## 7. Accessibility and touch interaction requirements

- Minimum touch target 48×48 dp with adequate spacing between actions.
- All primary actions reachable one-handed in portrait within the lower/central screen zones; destructive actions not in swipe-prone zones.
- Undo/redo always available for scene and property edits.
- Virtual keyboard: inputs scroll into view; no permanent overlay covering the canvas or inspector.
- System bars/safe areas respected in both orientations; no content under gesture areas.
- Text sizes and contrast meet readability on small screens; no color-only status indication.
- Interruption recovery: incoming call, app switch, or low-memory kill must not lose more than one autosave of work.
- Long-press context menus and confirmations for destructive actions (delete project/scene/entity).

## 8. Offline-first behavior and asset storage constraints

- Projects, imported assets, and editor preferences stored locally. Imported assets are copied into project storage (content URIs are not stable across reboots and must not be referenced directly).
- Asset storage budget: large imports warn the user when approaching device storage limits; engine tracks approximate project size.
- Optional cloud sync (Supabase) may be added later as an opt-in feature; removing the network must never break core editing.

## 9. Verified support matrices

Status: `expected` = from cited desktop research (see technology evaluation); `verified` = tested on real hardware. Everything below is `expected` until Phase 2+ device validation — no device is connected in this environment, and nothing is claimed as verified.

### Browser game export (Web)
| Environment | WebGL 2 | WebGPU default |
|---|---|---|
| Chrome/Edge desktop (recent) | expected | expected |
| Firefox desktop (Windows 141+) | expected | expected (Windows / Apple-silicon macOS only) |
| Safari macOS / iOS 26+ | expected | expected |
| Chrome Android 12+ (Qualcomm/ARM GPUs) | expected | expected (GPU-staged rollout) |
| Firefox Android | expected | not expected yet |

### Android WebView (editor APK host + Android game export)
| Capability | Status |
|---|---|
| Hardware-accelerated WebGL 2 | expected — verify per device |
| WebGPU on by default | not expected yet (Chromium ~145–146 staged) |
| Content-URI file access via Capacitor bridge | expected — verify |
| Lifecycle/background handling | expected via plugins — verify |

### iOS (game export only)
| Capability | Status |
|---|---|
| WebGL 2 in WKWebView | expected — verify |
| WebGPU in WKWebView | not expected by default (Safari 26+ only) |
| IPA build/sign | requires macOS/Xcode or CI — hard external requirement |

## 10. Known unknowns / open questions

1. Exact WebGPU behavior in the WebView version bundled with the editor APK per test device.
2. Rapier's measured mobile cost (Phase 2+ benchmark).
3. On-device Android export feasibility boundary (X-03).
4. Which specific Android device is the low/mid-range benchmark profile (user input pending).

## 11. Next steps

Phase 2 (Prompt 02) implements the capability probe, project format skeleton, and demo scene, and starts device validation against these requirement IDs.
