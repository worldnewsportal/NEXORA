# Editor UX (Phase 4)

Status: implemented in `src/editor/Editor.tsx` + panels/sheets. UI logic type-checks, lints and is included in the production build. **Manual interaction was NOT verified on a physical touch device in this session.**

## Information architecture

- **Top bar**: project switcher (logo/name → Projects sheet), save-state indicator, Undo, Redo, Save, Settings, Play.
- **Viewport** (top of center column on mobile; flexible center on tablet/desktop): live Three.js scene, engine/quality badge, selected entity chip, Play button, perf line (FPS, frame ms, draw calls, triangles), viewport tools (gizmo mode cycle, snap toggle, focus, reset camera), onboarding card on first run, context-lost overlay.
- **Mobile (< md breakpoint)**: viewport ≈ 38dvh, then the active panel with a header strip and a 5-item bottom navigation (Hierarchy, Inspector, Assets, Scripts, Console) with safe-area bottom padding; 56 px tall nav targets.
- **Tablet / desktop (md+)**: three columns — left Hierarchy (248 px, lg 264), center viewport + bottom drawer (Console / Assets / Scripts tabs, h-44/48), right Inspector (308 px, lg 328). Sheet dialogs become centered modals.
- **Sheets**: Projects (create from template, open, delete, import/export `.nexora`), Settings (language, quality, left-handed layout, profiler).
- **Toasts**: non-blocking status messages (save, undo label, export/import, asset results, errors), `aria-live="polite"`.

## Interaction patterns

- Touch targets: icon buttons 40–44 px, primary actions ≥ 44–48 px height, bottom nav 56 px, list rows 44 px; sliders have 36 px track height and native thumb dragging.
- Gizmo edits: snapshot pushed on drag `start`, visual scene updated immediately during drag without React re-renders, React state + autosave mark on `end`.
- Slider/material edits coalesce into one undo step per control per ~900 ms via `History.push(label, snap, coalesceKey)` so dragging a slider doesn't flood undo.
- Destructive actions (delete project/asset, delete entity via Inspector) use confirmation where risky (`window.confirm` for projects/assets; entity deletion is undoable).
- Autosave: 2.5 s debounce after mutations, save on `pagehide`, `beforeunload` warning when dirty, `Ctrl/Cmd+S` save, `Ctrl/Cmd+Z` undo, `Shift+Z/Ctrl+Y` redo (disabled while typing or in Play).
- Recovery: project list sorted by `updatedAt`; on launch the most recent project opens automatically; if none exist a `Neon Arena` project is seeded so the app is never an empty placeholder.

## Visual language

Dark navy (`#040816`) with cyan/violet neon accents, rounded 2xl cards, subtle borders, monospace diagnostics. Custom inline SVG favicon + `public/icon.svg`. No remote fonts or images (works offline).

## Known gaps

- No multi-select, no drag-to-reparent in hierarchy (parent is changed via Inspector select), no context menus, no numeric keyboard-friendly transform text inputs (sliders only), no theme switch (dark only), no i18n for a few English-only labels (Disable/Enable entity, report button, DUPLICATE texts), no onboarding deep links.
- Undo snapshots are whole-scene JSON (capped at 60 entries) — fine for small/mobile scenes, not for very large worlds.
- On old Android WebView (< 100) CSS `dvh`/`env()` support may degrade; Capacitor 9 minSdk is 26 and ships a modern WebView requirement is not enforced.
