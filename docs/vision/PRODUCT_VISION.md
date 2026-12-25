# NEXORA — Product Vision

Status: **Phase 1 planning document** (no engine code implemented yet)
Last updated: 2026-12-25

---

## 1. Scope of this document

Defines what NEXORA is, who it is for, what the first releasable version includes, and what it explicitly does not promise. Later documents (requirements, roadmap, risk register) build on this one.

## 2. What NEXORA is

NEXORA is an **independent, general-purpose 3D game engine and editor built around Three.js**. Three.js is the rendering foundation; NEXORA supplies everything around it that makes it an engine: the project model, scene/entity/component system, asset pipeline, TypeScript scripting SDK, play mode, build/export system, and the editor application itself.

Key identity statements (binding for all phases):

- NEXORA is **not** a single game, a demo, or a project whose goal is one playable APK.
- NEXORA is **not** a fork of Three.js. It is a modular engine layer on top of it.
- NEXORA does **not** claim AAA visual or runtime parity with Unreal or Godot. That is a distant aspiration, not a promise.
- Game creators write **TypeScript** through the NEXORA SDK. There is no custom NEXORA scripting language in the initial scope.

## 3. The two deliverables that must never be confused

| Deliverable | What it is | Notes |
|---|---|---|
| **NEXORA Editor (Android APK)** | The development tool: a touch-first authoring app installed on an Android phone | Mandatory initial host platform for the editor. Works offline-first: create/open/edit/save projects, edit scenes, entities, properties, TypeScript scripts, run local play mode, view logs, initiate export. No desktop PC, mouse, or keyboard required for routine use. A browser-based desktop editor may exist later as an additional interface, never as a replacement. |
| **Exported game builds** | What the editor produces from a project | Web (standard web build), Android (debug APK / release AAB), iOS (Xcode archive/signing workflow). These are distinct artifacts from the editor APK. |

## 4. Target platforms

- **Game export targets (initial):** Web, Android, iOS.
- **Editor host platform (initial, mandatory):** Android (installable APK).
- **Future extension points (not promised):** Windows, macOS, Linux desktop builds; console only as a distant, conditional goal requiring platform-holder SDK access and licensing.

One shared project format, one TypeScript SDK, one content pipeline; NEXORA builds per-target with capability detection, platform adapters, documented fallbacks, and per-platform settings. Feature availability and performance are **not** promised to be identical across platforms.

## 5. User personas

### P1 — The phone-only developer (primary)
Creates and edits games entirely from an Android phone. No desktop PC. Needs: touch-first controls, portrait/landscape layouts, virtual-keyboard-aware forms, interruption/recovery (calls, app switching), file picker / content-URI based import, offline editing and preview. This persona drives the editor's mandatory Android APK requirement.

### P2 — The web-first developer
Works in a desktop browser. Uses mouse/keyboard editing when available. Shares the same project format and workflows; benefits from the browser editor interface when it ships.

### P3 — The small-team creator
Uses the editor to prototype gameplay and iterate on scenes/scripts, then hands builds to players or a small test audience via Web or Android. Cares about export reliability and honest performance guidance.

## 6. Key workflows

1. **Project lifecycle:** create project → autosaved versioned project data → reopen / recover after interruption.
2. **Authoring:** import assets (glTF/GLB primary) → build scene graph → add entities and components → edit transforms and properties → attach TypeScript scripts via the SDK.
3. **Play mode:** run, pause, stop, inspect — locally on the device, offline.
4. **Build/export:** initiate Web and Android game builds; iOS export handed to the Apple toolchain (macOS/Xcode or CI). Android game export on-device is investigated only as far as the local toolchain genuinely permits; otherwise a documented remote CI build fallback is provided and clearly labeled as remote.
5. **Debug:** view engine/editor logs and script errors in the app.

## 7. Minimum viable engine (MVE) vs later features

**In the MVE (implemented and tested before being called done):**
- Versioned project format with deterministic serialization and migration path
- Scene graph authoring (entities, transforms, core components)
- glTF/GLB asset import and preview
- Material/lighting basics, camera, input, audio primitives
- TypeScript scripting SDK with local play mode (run/pause/stop/inspect)
- Offline-first save/reopen/recover
- Touch-first Android editor APK; Web/Android game export

**Explicitly later (not in first release):**
- Advanced physics tuning, advanced lighting/shadows, post-processing stacks
- Asset store / marketplace, collaboration, cloud sync
- Desktop or console export targets
- Any custom scripting language

## 8. Product principles

1. **Honesty over marketing.** Unverified platform/device claims are labeled unverified. Performance numbers are hypotheses until measured on real devices (see `docs/performance/MOBILE_BUDGETS_AND_BENCHMARK_PLAN.md`).
2. **Offline-first.** No mandatory account, cloud service, or network for core editing or local preview. (A Supabase client exists in the starter for optional future sync; core editing must work without it.)
3. **Touch-first, not touch-tolerant.** Controls designed for thumbs and taps first; mouse/keyboard is an enhancement.
4. **Small, testable architecture.** TypeScript everywhere; no framework or language proliferation without documented need.
5. **Accuracy about packaging.** Capacitor (or similar) is a native application shell hosting web technologies. It does not make Three.js a native renderer and does not guarantee native-engine performance.

## 9. Explicit exclusions (first release)

- No AAA visual parity claims.
- No desktop or console export in the first release (extension points kept open).
- No arbitrary runtime code execution from untrusted projects.
- No cloud service dependency for core editing or local preview.
- No iOS IPA generation directly on an Android phone — ever; iOS requires Apple's toolchain (macOS/Xcode or suitable CI).
- No custom NEXORA scripting language.

## 10. Known unknowns

- Whether WebGPU is usable inside the specific Android WebView versions the editor will ship with (rollout is GPU/model dependent; WebGL 2 is the safe baseline).
- Whether on-device Android game export (Gradle/toolchain) is practical within phone memory/storage limits, or must fall back to remote CI builds.
- Real device performance: no physical Android test device is connected to this environment; all targets are unvalidated hypotheses until the benchmark protocol runs.

## 11. Next steps

See `docs/roadmap/ROADMAP.md` and the phase report. Immediate next phase (Prompt 02) tasks are listed at the end of the phase report.
