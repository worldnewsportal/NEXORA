# Animation (Phase 5)

Status: **implemented minimal runtime**, exported from SDK; **not directly unit-tested**; no animation editor UI or keyframe authoring yet.

## `AnimationController` (`src/engine/animation/animationController.ts`)

- Wraps a `THREE.AnimationMixer` for a loaded glTF/model root and its `AnimationClip[]`.
- API: `list(): ClipInfo[]` (name, duration, tracks), `play(name?, loop=true)`, `pause()`, `resume()`, `stop()`, `setSpeed(speed)`, `update(dt)`, `get currentClip`, `dispose()`.
- Used by the editor viewport preview (plays the first available clip of imported glTF models, looping) and available for Play-mode model bindings.
- The Play arena additionally applies procedural "spin" animation to entity roots (Y rotation and small X sway) for visual feedback.

## Not implemented (honest gaps)

- No animation timeline, keyframe editor, clip blending/cross-fade, state machine, root-motion extraction, events, or avatar retargeting.
- Play mode only plays glTF clips if a model entity is loaded and the controller is wired; the arena demo focuses on primitives + simulated physics.
- `AnimationController` speed/pause/resume is not persisted in project data.
