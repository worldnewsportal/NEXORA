# NEXORA — Roadmap

Status: **Phase 1 planning document.**
Date: 2026-12-25

---

## 1. Scope

Sequenced plan for the 10-prompt series and beyond. Each phase depends on the previous phase's implementation and documentation. Nothing later than Phase 1 is committed in detail; later phases are planned at milestone level and refined when reached.

## 2. Phase plan

### Phase 1 — Vision, research, requirements, feasibility (this phase) — **complete (docs only)**
Vision, cited technology research, requirements, performance budgets/protocol, decisions, risk register, roadmap. No engine code. Phase report and next-task list in `docs/PHASE_1_REPORT.md`.

### Phase 2 — Engine core skeleton + capability probe
- Versioned project format (schema, deterministic serialization, save/load).
- Renderer abstraction with capability detection (WebGL 2 baseline, WebGPU probe) and stats overlay.
- `scene-min` demo fixture; runnable play-mode shell in the web runtime.
- First tests, lint, CI wiring.
- Exit criteria: project saves/reloads deterministically; demo renders on desktop browser with capability report.

### Phase 3 — Editor UI foundation (touch-first)
- Project list/create/open flows; scene hierarchy; touch inspector for transforms and core components; undo/redo; touch gizmos.
- Virtual-keyboard and safe-area handling; portrait/landscape layouts.
- Exit criteria: a scene can be built and edited entirely by touch in a browser.

### Phase 4 — Android editor APK (Capacitor shell)
- Capacitor wrap of the editor; file picker/content-URI import; lifecycle, autosave/recovery on Android; storage behavior.
- Real-device validation: install, WebGL 2 rendering, file access, interruption recovery — with environment records; anything untested is labeled unverified.
- Exit criteria: editor APK installs and runs the Phase 3 workflows on a real Android phone.

### Phase 5 — Asset pipeline + scripting SDK
- glTF/GLB import with validation; asset browser/preview; KTX2 investigation.
- TypeScript scripting SDK (lifecycle, input, entity access); in-editor script editing; script errors surfaced in-app.
- Exit criteria: an imported model can be placed, scripted, and played locally.

### Phase 6 — Physics (Rapier) + audio + lighting basics
- Rapier adapter (lazy-loaded, opt-in component); measure mobile cost per the benchmark protocol.
- Audio primitives; lighting/material basics via TSL.
- Exit criteria: `scene-full` runs; physics budgets measured on device and compared to hypotheses.

### Phase 7 — Web game export
- Reproducible web build of a game project (game runtime bundle, no editor code); build report with tool versions.
- Exit criteria: an exported web game plays from a static host.

### Phase 8 — Android game export
- Debug APK / release AAB pipeline (Gradle/Android tooling); on-device export feasibility investigated with honest local/remote boundary; signing secrets outside source control.
- Exit criteria: exported debug APK installs and runs; boundary between local and remote build steps documented with evidence.

### Phase 9 — Performance + quality tiers
- Tier system (Low/Balanced/High/Experimental) driven by capability probe; benchmark suite runs; budgets revised by measurement.
- Exit criteria: benchmark results published with environment records; tier auto-selection works on test devices.

### Phase 10 — iOS export path + stabilization
- Xcode project/archive workflow (macOS/CI only; never claimed from a phone); documentation for the signing route; stability, recovery, docs polish.
- Exit criteria: an iOS archive is built and verified on macOS/CI, or the blocker is documented precisely.

### Beyond the series (not committed)
Desktop extension points (Windows/macOS/Linux), optional cloud sync (Supabase), collaboration, advanced rendering. All remain unimplemented and unadvertised until built and tested.

## 3. Sequencing rules

- No phase claims a feature "done" without implementation + tests + (for device features) real-device evidence or an explicit `unverified` label.
- Documentation in `/docs` is updated at the end of every phase.
- Decisions that conflict with `INITIAL_TECHNICAL_DECISIONS.md` require a recorded decision change, not silent drift.

## 4. Open questions affecting the roadmap

1. Benchmark target device model (affects Phase 2/6/9 timing).
2. On-device Android export boundary (resolved with evidence in Phase 8).
3. Whether Supabase-backed optional sync ever enters scope (user decision; not required for core editing).
