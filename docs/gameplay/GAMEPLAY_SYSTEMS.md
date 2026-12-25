# Gameplay Systems — Play Arena Demo (Phase 6)

Status: implemented in `src/runtime/PlaySession.ts` + `src/samples/scripts.ts` + `src/runtime/GameOverlay.tsx`. Type-checks, builds, and its logic dependencies (physics, scripts, input, audio, nav/AI) are unit-tested; **the runtime itself has not been run in a real browser/device in this session**.

## What Play mode does

1. Creates an Engine loop + Three renderer + Rapier world (gravity −19.6).
2. Builds neon arena: visual ground/grid/ring/walls/stars/lights; static physics ground + 4 walls.
3. Instantiates the **active scene's** enabled mesh/model entities:
   - primitives → meshes with material data; `spin` animation;
   - entities with a `physics` component → Rapier bodies (player/coins/sentry are added on top);
   - glTF models via `ModelProvider` (async; only if no physics component).
4. Runtime actors:
   - **Player**: dynamic sphere r=0.45, spawn (0,−0.4,3.8); PlayerController script (TypeScript SDK): acceleration toward input axis, sprint speed 6.4 vs 4.4, grounded downward raycast (≤0.62), jump vy=8.6 with 0.28 s cooldown + sound + UI event, faces movement direction (atan2), respawn guard if y<−6.
   - **Sentry**: octahedron + rotating ring; SentryAI script using `NavigationGrid` A* over a 16×16 grid + `createSentryBrain()` FSM patrol→chase→search; waypoints around the arena; reports state changes to HUD; speed 2.0 patrol / 3.4 chase / 2.4 search; captures player within 0.85 units → `onCaught`.
   - **Shards**: 5 static sensors (r=0.62) with rotating/pulsing torus meshes at fixed positions. Player overlap → score++, shard hidden, body removed, sound, log; 5/5 → victory (engine paused, jingle). Caught → health −34, knockback velocity away + up, 1.4 s invulnerability with emissive pulse, sound, log; health ≤0 → game over.
5. Camera: third-person orbit follow (yaw/pitch via drag, smooth lerp), resizes with canvas.
6. HUD/overlay: score x/5, sentry state chip (PATROL/CHASE/SEARCH), health bar, pause/exit, mute toggle, profiler toggle (FPS, frame ms + p95, physics ms, script ms, draw calls, triangles, geometries, textures, pixel ratio, JS heap if exposed), pause menu with resume/restart/quality switch/exit, loading + game-over/victory screens with Play again.
7. `getReport()` returns an exportable `nexora.benchmark` JSON (metrics, script metrics/errors, user agent, concurrency/memory hints). Editor captures the last session report into the exported editor report.

## Controls
Touch: joystick + JUMP + RUN, drag background to orbit, pause/exit buttons. Keyboard: WASD/arrows, Space, Shift, E, mouse-drag orbit, quality via pause menu.

## Honest limitations
- Only the arena scenario is implemented; no generic visual game logic editor, no "add component in scene = playable game" export. Scene physics entities do take part in Play physics.
- Sentry navigation grid ignores dynamic crates (obstacles not marked on the grid) — may walk through crates.
- Sentry state display relies on state callbacks; fine for demo. Player collision with sentry is not physical (distance check only).
- Coins/shards are fixed positions, not scene-authored entities.
- Restart rebuilds arena actors; async model loads from a previous run may finish late (guarded by disposed flag but not per-generation).
- Session report isn't persisted across reloads (kept in memory and only attached to editor report after exiting Play).
