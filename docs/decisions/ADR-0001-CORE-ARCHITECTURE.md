# ADR-0001 — Core Architecture: Facade over State-Machine Engine, Data-Oriented Scene, Adapter Renderers

Status: Accepted (Phase 2) · Date: 2026-12-25

---

## Context

Phase 2 required the smallest reliable foundation for a modular Three.js-based engine that runs on Web, Android, and iOS: explicit lifecycle, controlled frame loop, versioned project/scene formats, and platform-safe renderer abstraction — with tests, no hidden globals, and no premature abstraction.

## Decision

1. **Facade pattern (`NexoraEngine`) over a strict core.** The core `Engine` owns lifecycle, time, events, services, and logging; the facade composes it with renderer, storage, and scene factories and is the only surface game code sees.
   - *Alternative considered:* exposing the core `Engine` directly. Rejected: it would leak storage/renderer wiring into game code and make the editor's deeper access awkward.
2. **Data-oriented scene with a runtime wrapper.** Serialization always reads a plain `SceneData` structure (stable IDs, quaternion transforms); a `Scene` class mutates it through explicit methods and (later) syncs a Three.js graph from it.
   - *Alternative considered:* serializing Three.js objects directly. Rejected: Three objects are not stable serializable contracts and would tie the format to renderer internals.
3. **Fixed-step accumulator with clamped delta** (`Time`), capped at 240 steps/frame, with `resetClock()` on pause boundaries.
   - *Alternative considered:* variable-step simulation only. Rejected: determinism (tested) is required for replay, networking, and debugging.
4. **Renderer behind an adapter interface with capability detection.** WebGL 2 backend implemented on Three.js `WebGLRenderer`; WebGPU detected and reported but not implemented — `webgpu` preference throws honestly instead of faking.
   - *Alternative considered:* adopting Three's `WebGPURenderer` now (it has a WebGL 2 fallback). Rejected for Phase 2: still labeled experimental upstream, and its fallback behavior differences (NodeMaterial/TSL path) add risk before the benchmark data exists; the adapter interface keeps this swappable (recorded for revisit in Phase 9).
5. **Validation at every boundary.** Config, manifest, bundle, and scene are validated on save and load; projects newer than the engine are refused, older ones migrated; unknown fields preserved via `extra`.
6. **Storage behind `StorageAdapter`** (localStorage now, memory for tests; IndexedDB and Capacitor Filesystem later) — the engine never touches platform storage APIs directly.
7. **Events and logging as infrastructure, not conveniences.** Typed `EventBus` with handler-error isolation; structured `Logger` with bounded buffer for the editor's log view.

## Consequences

- Positive: every requirement of the phase is testable headlessly (26 tests, no browser needed); the editor can be built against the facade without touching core; renderer/backend swaps are local.
- Negative/accepted: the `Scene`-to-Three sync is not written yet (Phase 3), so nothing renders from project data yet — intentional scope cut; `NexoraEngine.create` currently hardwires the WebGL adapter construction after capability check (minor duplication to clean when the WebGPU backend lands).
- Neutral: ID generation uses time+counter+random — unique per machine, not cryptographically opaque; sufficient for local-first projects.

## Compliance with prior decisions

Consistent with Phase 1 decisions D1 (TypeScript), D2 (WebGL 2 baseline, WebGPU optional), D4 (React only for editor), D8 (versioned format, deterministic serialization), D9 (module separation). No prior decision is changed by this ADR.
