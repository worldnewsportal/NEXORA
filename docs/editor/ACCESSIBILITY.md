# Accessibility Notes (Phase 4)

What exists:
- Semantic buttons with `aria-label` (icon-only actions), `aria-pressed` for toggles/tabs, `aria-current="page"` on bottom nav, `aria-live="polite"` status regions (save state, toasts), `role="dialog"` + `aria-modal="true"` on sheets, `role="switch"`/`aria-checked` for setting toggles, `role="status"` toasts, `role="application"` on the virtual joystick (with label).
- Form labels via visible text or `aria-label` on inputs/selects/sliders; sliders expose min/max/step and current numeric value next to them.
- Focus rings via `:focus-visible` cyan outline; `prefers-reduced-motion` disables animations/transitions.
- Contrast: slate-100/300 on `#040816`/`#071026` is high contrast; muted slate-500/600 text is used only for secondary/disabled hints and may fall below WCAG AA for small text.
- Touch targets mostly 40–48 px; small palette swatches are 36 px and hierarchy action buttons 36 px — below the 44 px ideal; flagged for improvement.
- Language: English + Arabic with `dir="rtl"` applied to `<html>`; layout uses logical properties (`ms-`, `me-`, `start-`, `end-`, `paddingInlineStart`) in most components so RTL mirrors correctly. Some English-only labels remain (documented in EDITOR_UX.md).

Known gaps / NOT TESTED:
- No formal WCAG audit or screen-reader (TalkBack) session was run.
- Canvas/WebGL viewport interaction is inherently pointer-based; there are no keyboard-only equivalents for tap-select/gizmo, no text alternative describing scene contents.
- Focus trapping inside modal sheets and Escape-to-close are not implemented.
- Virtual joystick has no keyboard alternative on device (Play mode keyboard works on desktop).
- Color-only indicators exist (shape icons, save dot); most also carry text labels.
