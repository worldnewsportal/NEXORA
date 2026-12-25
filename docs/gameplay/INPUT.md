# Input (Phase 6)

Status: implemented (`src/engine/input/inputManager.ts`), unit-tested (mapping, dead zone, virtual controls, wasPressed, DOM attach/detach), **not manually tested on touch hardware**.

## `InputManager`

- Constructor: `{bindings: ActionBinding[], deadZone?: number}` — `DEFAULT_INPUT_BINDINGS`:
  - `move.forward` ← KeyW / ArrowUp / gamepad 12
  - `move.back` ← KeyS / ArrowDown / 13
  - `move.left` ← KeyA / ArrowLeft / 14
  - `move.right` ← KeyD / ArrowRight / 15
  - `jump` ← Space / 0, `interact` ← KeyE / 2, `sprint` ← ShiftLeft/ShiftRight / 1
- Keyboard: `attach(target)` binds keydown/keyup/blur (repeat ignored; returns disposer and tracked for `dispose()`), or drive with `handleKeyDown(code)` / `handleKeyUp(code)` in tests/other hosts.
- Virtual touch: `setVirtualAxis(x,y)` with dead zone rescale `sign(v)*(|v|-dz)/(1-dz)`, clamped; keyboard and virtual axes combine then normalize to unit length. `setVirtualLook`, `pressVirtual(action)`, `releaseVirtual(action)`.
- Queries: `isDown(action)` (keyboard OR virtual), `wasPressed(action)` (this frame only; cleared by `endFrame()`), `axis()`, `look()`, `snapshot()`, `reset()`.
- Gamepad: `pollGamepad()` reads `navigator.getGamepads()` first connected pad, applies dead zone to axes, maps buttons; safe no-op without API.
- Action remapping at runtime is not implemented (bindings fixed at project format level: `manifest.inputMap` reserved, currently empty; Editor does not yet expose a binding editor).

## Play mode mapping

Joystick (GameOverlay) → `setVirtualAxis`; JUMP/RUN buttons → `pressVirtual`/`releaseVirtual('jump'|'sprint')`; PlayerController script reads axis, jump, sprint; camera orbit from pointer drag background. Keyboard fallback works in desktop browsers.
