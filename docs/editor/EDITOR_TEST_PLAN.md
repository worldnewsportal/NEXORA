# Editor Test Plan

## Automated (verified locally)
- `npm run typecheck` — strict TS, 0 errors.
- `npm run lint` — ESLint flat config, 0 errors/warnings.
- `npm test` — 63 tests / 7 files:
  - `src/engine/__tests__/gameplay.test.ts` — Rapier physics settle/raycast/impulse/removal/sensor events; nav grid path/obstacle/unreachable; sentry FSM + sentry script; input mapping/dead zone/virtual controls/DOM attach; audio no-WebAudio and fake-context behavior; ScriptSystem lifecycle/narrow context/timers/error isolation/PlayerController movement & jump.
  - `src/engine/__tests__/content.test.ts` — asset import/hash/dedupe/limits; glTF validation + parsing a minimal embedded glTF (requires ProgressEvent polyfill in Node); `.nexora` archive round-trip and hostile archives (traversal, too many entries, missing parts/assets, malformed JSON).
  - `src/editor/__tests__/editor.test.ts` — sceneOps add/rename/reparent/cycle guard/duplicate/delete/physics/model/hierarchy/snapshot; History undo/redo/limit/coalescing; quality tiers + overrides + device recommendation; i18n key coverage/RTL; templates valid + bundle validation.
  - Existing core/project/eventBus/time tests (26).
- `npm run build` — production Vite build succeeds.

## Manual test checklist (NOT YET EXECUTED on device here — run on your phone)

Use `http://127.0.0.1:5173/` in the phone browser or the CI APK.

1. First launch: `Neon Arena` seeds, viewport shows arena, onboarding card appears, "Got it" dismisses and persists after reload.
2. Orbit with one finger, pinch zoom, two-finger pan; tap entities to select (selection box + Inspector/selected chip update); tap empty space keeps/changes selection sensibly.
3. Add each shape + Empty from Hierarchy; drag gizmo translate/rotate/scale; Undo (toolbar + Ctrl+Z) restores; Redo restores; slider drag yields single undo step.
4. Inspector: rename on blur/Enter, parent change rejects cycles (toast), material sliders/colors update viewport live, physics add/remove/edit persists through save/reload.
5. Assets: import a `.glb` (stats message appears), duplicate import reuses asset ("duplicate detected"), add model to scene, glTF renders, delete disabled while in use. Import an image → thumbnail; audio asset listed.
6. Projects: create with each template, switch, delete (confirm), export `.nexora` then re-import; corrupted archive shows error toast, not a crash.
7. Autosave: edit, wait ~3 s → saved state; reload page → edits persisted. Dirty state shows "Unsaved"; save via button/Ctrl+S.
8. Play: transition overlay loads physics; joystick/JUMP/RUN work; shards collect with sound & score; sentry chases/catches reducing health, knockback + invulnerability flash; victory (5/5) and game-over screens with Play again; pause/resume/restart/exit; quality switch inside pause; profiler shows plausible numbers; exiting resumes editor and rendering.
9. Settings: switch English/العربية → text and RTL mirror; quality tier changes viewport; left-handed joystick flips Play controls; profiler toggle.
10. Rotate device portrait↔landscape during editing and while paused in Play; safe areas respected on notch devices.
11. Offline web (production preview/PWA): load once online, enable airplane mode, reload → app shell still loads from service worker (cache hashed assets after first load).
12. Physical APK smoke test after CI artifact: install, launch, verify WebView loads bundled editor offline, create project, import GLB from Downloads via file picker, Play.

## Known test gaps
No automated React component tests, no Playwright/E2E browser run (WebGL unavailable in this environment), no Android instrumentation tests, no real-GPU frame captures.
