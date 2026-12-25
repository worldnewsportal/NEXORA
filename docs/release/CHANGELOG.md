# Changelog

All notable changes to NEXORA Studio. Dates are 2026-12-25 (single-day build session). No release has been tagged yet.

## [Unreleased] — Phase 1–10 build

### Phase 1 — Vision, research, feasibility
- Added planning/vision/research/architecture/roadmap/risk/performance planning docs.

### Phase 2 — Core engine & project format
- Engine lifecycle (`Engine`, `NexoraEngine`), fixed-step time, event bus, logger, render adapter (WebGL 2; WebGPU detected only), scene data + validation, project format/validation/compatibility/migration, ProjectStore (localStorage).
- 26 initial tests.

### Phase 3 — Rendering & mobile performance
- Quality tiers expanded (`low`/`balanced`/`high`/`experimental`) with overrides and device recommendation.
- Three.js editor viewport: primitives, materials, lights/fog/grid/stars, OrbitControls, TransformControls gizmo, tap-select, glTF previews, adaptive resolution, stats, context-loss handling.
- Play arena renderer with quality switching and profiler metrics.

### Phase 4 — Touch-first editor
- Full React editor shell: top bar, viewport toolbar, hierarchy, inspector, assets, scripts, console, projects/settings sheets, mobile bottom nav, desktop 3-column layout, safe-area support.
- Scene ops with cycle-safe reparenting, duplicate, subtree delete; History undo/redo with coalescing; autosave/`pagehide` save/unsaved warnings; templates (`starter`/`arena`/`empty`); seeded `Neon Arena`.
- English/Arabic i18n with RTL; PWA manifest/icon/service worker (production web only); onboarding and toasts.

### Phase 5 — Assets, materials, animation
- Asset store (Memory + IndexedDB), SHA-256 hashing, duplicate detection, kind classification, 40 MB limit; glTF validation/parser stats/dispose/fit; `AnimationController`; `.nexora` archive (fflate) export/import with security validation; material controls in inspector; assets panel with thumbnails.

### Phase 6 — Physics, input, audio, gameplay
- Rapier 3D adapter (lazy WASM): bodies, colliders, sensors/events, raycast, impulses; InputManager (keyboard/virtual/gamepad, dead zone); AudioSystem (unlock, mixer, tones, buffers, panner).
- Playable arena: player controller, 5 collectible shards, sentry with FSM navigation (patrol→chase→search), capture/health/invulnerability, victory/game-over, touch HUD/joystick, pause/restart/quality/profiler, benchmark report.

### Phase 7 — Scripting SDK, UI, navigation, AI
- `ScriptSystem` + `defineScript` with narrow Proxy context, timers, error isolation (disable after 5 errors), metrics; TypeScript-only scripts compiled at build.
- `NavigationGrid` A* (corner-cut safe, nearest walkable), `StateMachine`, sentry brain; sample scripts `createPlayerScript`, `createSentryScript`; Scripts panel; UI system docs.

### Phase 8 — Cross-platform build & packaging
- Capacitor 9 Android project added (`android/`), `capacitor.config.ts`, PWA manifest/icon/SW registration, offline docs; Vite production build verified locally (dist sizes recorded).
- GitHub Actions workflow `.github/workflows/android.yml`: gates → dist → cap sync → debug APK artifact; optional signed release APK/AAB from 4 secrets with cleanup. Standalone game export route documented (not implemented). iOS documented BLOCKED.

### Phase 9 — Profiler, security, quality, release
- Profiler docs, threat model (T1–T15), quality gates, release checklist, known issues, signing guide.
- Verified local gates: typecheck/lint/63 tests/build/sync.

### Phase 10 — Integration, docs, handoff
- Final status report, README, SDK reference, documentation index, GitHub linking guide; added tests for content/editor (`content.test.ts` 8 tests, `editor.test.ts` 13 tests); git repo initialized with initial commit (excluding node_modules/dist/secrets).
