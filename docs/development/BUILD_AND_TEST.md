# NEXORA — Build and Test

Status: Phase 2. Date: 2026-12-25. Tool versions are recorded from the actual run below.

---

## 1. Commands

| Task | Command |
|---|---|
| Install | `npm install` |
| Dev server | `npm run dev` |
| Unit tests | `npm test` (Vitest, `vitest run`) |
| Type check | `npm run typecheck` (`tsc --noEmit -p tsconfig.app.json`) |
| Lint | `npm run lint` (ESLint) |
| Production build | `npm run build` (Vite) |
| All checks | `npm test && npm run typecheck && npm run build` |

## 2. Toolchain (recorded 2026-12-25)

- Node: runs the Vite 7 toolchain; TypeScript 5.x (`typescript` ^5.5.3), strict mode
- Vite ^7.3.7, `@vitejs/plugin-react` ^5.1.1
- Vitest (added in Phase 2), jsdom environment
- three ^0.188.0 (installed Phase 2), `@types/three`
- React 18.3, `@supabase/supabase-js` ^2.57.4 (unused by the engine; optional future sync), `lucide-react` ^0.446.0

## 3. Verified results (Phase 2, actual run)

```
npm run typecheck  → OK (0 errors)
npx vitest run     → Test Files 4 passed (4), Tests 26 passed (26)
npm run build      → ✓ built in ~1 s
  dist/index.html                   0.70 kB
  dist/assets/index-*.css           5.99 kB
  dist/assets/index-*.js          142.71 kB (gzip 46.01 kB)
```

The bundle above is the starter app only; the engine is not yet imported by the app shell (editor wiring is Phase 3), so engine code is type-checked and tested but not yet in the runtime bundle.

## 4. Test layout

- `src/engine/__tests__/engine.test.ts` — lifecycle transitions, invalid transitions, config validation, pause behavior, hook error isolation, determinism.
- `src/engine/__tests__/time.test.ts` — delta clamping, accumulator behavior, determinism, resetClock, step cap.
- `src/engine/__tests__/eventBus.test.ts` — typed delivery, unsubscribe, handler-error isolation, dispose.
- `src/engine/__tests__/project.test.ts` — manifest/bundle validation, compatibility check, migrations, scene validation (dangling refs, cycles), deterministic serialization.

Tests run in a jsdom environment; the engine tests use an injected frame runner (no real rAF) and the memory storage adapter, so they are deterministic and browser-independent.

## 5. Conventions

- TypeScript strict mode; no `any` in engine code (a couple of `as never` casts in tests mark intentionally invalid fixtures).
- Imports use the `@/` alias; engine internals import relatively within `src/engine/`.
- No circular dependencies: core ← render ← scene ← project ← facade, verified by import review.
- Engine code must not import from `src/` app/editor code; the dependency arrow only points one way (runtime ← editor).

## 6. Known limitations

- The Android editor APK does not exist yet (Phase 4); nothing in this section has been verified on a device.
- No CI pipeline is wired yet (GitHub Actions or similar comes with the first remote repo); tests/typecheck/build are run locally in this environment.
