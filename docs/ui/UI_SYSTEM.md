# UI System (Phase 7)

Status: implemented for the editor/game overlay via React 18 + Tailwind CSS 3 + lucide-react icons. No general-purpose game-UI runtime/authoring system exists yet (honest scope).

## Editor UI

- Layout & responsive rules: see `docs/editor/EDITOR_UX.md` and `MOBILE_INTERACTION.md`.
- Components: `Editor` (orchestrator), `HierarchyPanel`, `InspectorPanel`, `AssetsPanel`, `ScriptsPanel`, `ConsolePanel`, `ProjectsSheet`, `SettingsSheet`.
- Design tokens: dark backgrounds `#040816`, `#050b1a`, `#060d20`, `#071026`; cyan `#22d3ee`, violet `#a578fa` accents; `rounded-xl/2xl/3xl`; borders `white/10`.
- State: local React state + refs; engine/viewport loops live in mutable refs to avoid re-render storms. Mutations bump a version counter; heavy stats update on timers.
- i18n: `src/editor/i18n.ts` dictionary with `translate(lang, key, vars)`; `dirFor('ar') === 'rtl'`; language/left-handed/profiler/onboarding stored in `localStorage` under `nexora:editor:settings:v1`.
- Overlays: toasts, onboarding card, context-lost notice, loading/error screens.

## Game HUD overlay (`src/runtime/GameOverlay.tsx`)

- Top HUD: pause/exit buttons, score x/5, sentry state badge; health bar; profiler toggle; mute toggle.
- Touch controls: virtual joystick (pointer capture, dead zone handled by InputManager), JUMP and RUN (press/release virtual actions), left/right-handed layout.
- Overlays: loading spinner, paused card (resume/restart/quality buttons/exit), game-over/victory card (score, health, Play again, exit), profiler panel.
- Polls `session.getHud()` every 120 ms; does not touch React per frame.
- Accessibility: labels, roles, aria-pressed on toggles (details in ACCESSIBILITY.md).

## Not implemented
Scene-authored HUD widgets, data-binding to script UI events (only `jump` logs), menus beyond the arena overlay, font/theme customization, localisation of Play overlay strings outside dictionary (some hardcoded English).
