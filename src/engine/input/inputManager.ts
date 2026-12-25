/**
 * Action-mapped cross-platform input (Phase 6): keyboard, pointer/mouse and
 * touch (virtual joystick/buttons feed setVirtualAxis/pressVirtual) plus
 * optional gamepad buttons. No DOM assumption beyond optional bindings so the
 * mapping logic is unit-testable in Node.
 */
export interface ActionBinding {
  action: string;
  keys?: string[];
  gamepadButtons?: number[];
}

export interface InputConfig {
  bindings: ActionBinding[];
  /** 0..1, values below deadZone are treated as zero. */
  deadZone?: number;
  sensitivity?: number;
}

export interface InputSnapshot {
  actions: Record<string, boolean>;
  axisX: number;
  axisY: number;
  lookX: number;
  lookY: number;
}

export class InputManager {
  private readonly bindings: ActionBinding[];
  private readonly keyToActions = new Map<string, string[]>();
  private readonly pressed = new Set<string>();
  private readonly virtual = new Map<string, boolean>();
  private readonly pressedThisFrame = new Set<string>();
  private axisX = 0;
  private axisY = 0;
  private lookX = 0;
  private lookY = 0;
  private readonly deadZone: number;
  private disposers: Array<() => void> = [];
  private gamepadIndex: number | null = null;

  constructor(config: InputConfig) {
    this.bindings = config.bindings;
    this.deadZone = config.deadZone ?? 0.18;
    for (const b of this.bindings) {
      for (const k of b.keys ?? []) {
        const list = this.keyToActions.get(k) ?? [];
        list.push(b.action);
        this.keyToActions.set(k, list);
      }
    }
  }

  /** Bind DOM keyboard events. Returns disposer; safe to call in non-DOM tests without calling this. */
  attach(target: { addEventListener: (t: string, fn: (e: Event) => void) => void; removeEventListener: (t: string, fn: (e: Event) => void) => void }): () => void {
    const down = (e: Event) => {
      const ke = e as KeyboardEvent;
      if (ke.repeat) return;
      this.handleKeyDown(ke.code || ke.key);
    };
    const up = (e: Event) => this.handleKeyUp((e as KeyboardEvent).code || (e as KeyboardEvent).key);
    const blur = () => this.reset();
    target.addEventListener('keydown', down);
    target.addEventListener('keyup', up);
    target.addEventListener('blur', blur);
    const dispose = () => {
      target.removeEventListener('keydown', down);
      target.removeEventListener('keyup', up);
      target.removeEventListener('blur', blur);
    };
    this.disposers.push(dispose);
    return dispose;
  }

  handleKeyDown(code: string): void {
    const actions = this.keyToActions.get(code);
    if (!actions) return;
    for (const a of actions) {
      if (!this.pressed.has(a)) this.pressedThisFrame.add(a);
      this.pressed.add(a);
    }
  }

  handleKeyUp(code: string): void {
    const actions = this.keyToActions.get(code);
    if (!actions) return;
    for (const a of actions) this.pressed.delete(a);
  }

  /** Virtual joystick input from touch UI. x,y in -1..1. */
  setVirtualAxis(x: number, y: number): void {
    const dz = this.deadZone;
    const apply = (v: number) => (Math.abs(v) < dz ? 0 : Math.sign(v) * ((Math.abs(v) - dz) / (1 - dz)));
    this.axisX = Math.max(-1, Math.min(1, apply(x)));
    this.axisY = Math.max(-1, Math.min(1, apply(y)));
  }

  setVirtualLook(x: number, y: number): void {
    this.lookX = Math.max(-1, Math.min(1, x));
    this.lookY = Math.max(-1, Math.min(1, y));
  }

  pressVirtual(action: string): void {
    if (!this.virtual.has(action) || !this.virtual.get(action)) this.pressedThisFrame.add(action);
    this.virtual.set(action, true);
  }

  releaseVirtual(action: string): void {
    this.virtual.delete(action);
  }

  /** Poll connected gamepad (call once per frame). Safe when API unavailable. */
  pollGamepad(): void {
    try {
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = this.gamepadIndex !== null ? pads[this.gamepadIndex] : pads.find((p) => p && p.connected);
      if (!pad) return;
      this.gamepadIndex = pad.index;
      this.axisX = this.shiftAxis(pad.axes[0] ?? 0);
      this.axisY = this.shiftAxis(pad.axes[1] ?? 0);
      for (const b of this.bindings) {
        for (const idx of b.gamepadButtons ?? []) {
          const btn = pad.buttons[idx];
          if (btn?.pressed) {
            if (!this.pressed.has(b.action)) this.pressedThisFrame.add(b.action);
            this.pressed.add(b.action);
          } else {
            this.pressed.delete(b.action);
          }
        }
      }
    } catch {
      /* gamepad unavailable */
    }
  }

  private shiftAxis(v: number): number {
    return Math.abs(v) < this.deadZone ? 0 : v;
  }

  /** Action is active from keyboard OR virtual touch control. */
  isDown(action: string): boolean {
    return this.pressed.has(action) || this.virtual.get(action) === true;
  }

  /** True only on the frame the action was pressed. */
  wasPressed(action: string): boolean {
    return this.pressedThisFrame.has(action);
  }

  /** Read the movement axis: keyboard adds to virtual joystick. */
  axis(): { x: number; y: number } {
    let x = this.axisX;
    let y = this.axisY;
    if (this.pressed.has('move.left')) x -= 1;
    if (this.pressed.has('move.right')) x += 1;
    if (this.pressed.has('move.forward')) y -= 1;
    if (this.pressed.has('move.back')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  look(): { x: number; y: number } {
    return { x: this.lookX, y: this.lookY };
  }

  snapshot(): InputSnapshot {
    const actions: Record<string, boolean> = {};
    for (const b of this.bindings) actions[b.action] = this.isDown(b.action);
    const a = this.axis();
    return { actions, axisX: a.x, axisY: a.y, lookX: this.lookX, lookY: this.lookY };
  }

  /** Call at the end of each simulation frame. */
  endFrame(): void {
    this.pressedThisFrame.clear();
  }

  reset(): void {
    this.pressed.clear();
    this.virtual.clear();
    this.pressedThisFrame.clear();
    this.axisX = 0;
    this.axisY = 0;
    this.lookX = 0;
    this.lookY = 0;
  }

  dispose(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
    this.reset();
  }
}

export const DEFAULT_INPUT_BINDINGS: ActionBinding[] = [
  { action: 'move.forward', keys: ['KeyW', 'ArrowUp'], gamepadButtons: [12] },
  { action: 'move.back', keys: ['KeyS', 'ArrowDown'], gamepadButtons: [13] },
  { action: 'move.left', keys: ['KeyA', 'ArrowLeft'], gamepadButtons: [14] },
  { action: 'move.right', keys: ['KeyD', 'ArrowRight'], gamepadButtons: [15] },
  { action: 'jump', keys: ['Space'], gamepadButtons: [0] },
  { action: 'interact', keys: ['KeyE'], gamepadButtons: [2] },
  { action: 'sprint', keys: ['ShiftLeft', 'ShiftRight'], gamepadButtons: [1] },
];
