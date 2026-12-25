# NEXORA — Phase 2 Report

Phase: 2 of 10 — Core Architecture, Engine Lifecycle, Project Format
Date: 2026-12-25

---

## 1. Repository state inspected

Phase 1 docs present and unchanged; starter app untouched; no engine code existed prior to this phase. Started from `docs/architecture/02_Architecture_Core_and_Project_System.txt` (the phase brief).

## 2. Implemented (code, all type-checked and unit-tested)

**Engine core** (`src/engine/core/`)
- `engine.ts` — explicit `created→running⇄paused→stopped→disposed` lifecycle; single rAF frame loop; tick hooks wrapped with central error reporting; visibility-based pause.
- `time.ts` — pure fixed-step accumulator with delta clamping, 240-step cap, `resetClock()`.
- `eventBus.ts` — typed events, handler-error isolation, safe unsubscribe/dispose.
- `logger.ts` — structured logs with bounded buffer and sinks.
- `serviceRegistry.ts` — named lazy services, reverse-order deterministic disposal.
- `config.ts` — validated config with defaults; `state.ts` — state machine + frame-runner abstraction.

**Renderer** (`src/engine/render/`)
- `rendererAdapter.ts` — adapter interface + real capability detection (WebGL 2 context probe, `MAX_TEXTURE_SIZE`, WebGPU adapter probe). WebGL 2 is the only implemented backend — WebGPU is detected and reported, preference `webgpu` throws honestly.
- `webglAdapter.ts` — Three.js `WebGLRenderer` wrapper: deterministic disposal, context-loss/restored handling.
- `quality.ts` — Low/Balanced/High/Experimental tier settings + device-tier heuristic (hypotheses pending benchmarks).

**Scene** (`src/engine/scene/`) — stable-ID entity/component data model (quaternion transforms), full validation (dangling refs, cycles, rootOrder, schema), runtime `Scene` wrapper.

**Project** (`src/engine/project/`) — versioned manifest (format v1) + bundle validation, migration mechanism with compatibility check (newer = refused), `StorageAdapter` (localStorage/memory) + `ProjectStore`.

**Public API** — `NexoraEngine.ts` facade (`create/start/pause/resume/dispose`, project load/save/list/delete, scene/entity creation) and `index.ts` SDK surface.

## 3. Tests run (actual results)

```
npm test (vitest run) → Test Files 4 passed (4) · Tests 26 passed (26)
npm run typecheck     → 0 errors (strict mode)
npm run build         → ✓ built in ~1 s
```

Coverage: lifecycle transitions and errors, pause semantics, determinism (engine and time), event isolation, config/manifest/bundle/scene validation, cycle detection, migration compatibility, unknown-field preservation. 5 initial test failures were diagnosed (test bugs and two real spec bugs: default rotation needed a 4-number quaternion; `pause`/`resume` needed strict transitions) — all fixed, suite green.

## 4. Documentation created

`docs/architecture/ENGINE_ARCHITECTURE.md` (module map + state diagram), `docs/architecture/PROJECT_AND_SCENE_FORMAT.md`, `docs/api/CORE_API.md`, `docs/development/BUILD_AND_TEST.md`, `docs/decisions/ADR-0001-CORE-ARCHITECTURE.md`.

## 5. Known limitations (honest)

1. Nothing renders from project data yet — `Scene`→Three sync is Phase 3.
2. WebGPU backend not implemented (detected only), per ADR-0001 rationale.
3. Asset system is metadata-only; input/audio are format placeholders; storage is localStorage (IndexedDB adapter next).
4. No CI pipeline wired (no remote repo in this environment); nothing verified on a device (no Android device connected).

## 6. Unresolved questions

1. Benchmark target device model (still pending from Phase 1).
2. WebGPU adapter implementation timing — revisit after Phase 9 benchmark data (per ADR-0001).

## 7. Exact next tasks for Phase 3 (Prompt 03)

1. Editor UI foundation in React: project list/create/open screen; scene hierarchy view; touch inspector (transform editing).
2. Implement `Scene`→Three.js scene-graph sync so editor edits render live in play mode.
3. Touch-first interaction: 48 dp targets, undo/redo, portrait/landscape layouts, virtual-keyboard handling, safe areas (REQUIREMENTS §7).
4. IndexedDB `StorageAdapter` behind the existing interface.
5. Add editor-path tests and keep `npm test && npm run typecheck && npm run build` green.
