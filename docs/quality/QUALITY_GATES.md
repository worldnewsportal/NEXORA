# Quality Gates

Run locally before every push (and in CI `.github/workflows/android.yml`):

```bash
npm run typecheck   # tsc --noEmit (strict)
npm run lint        # eslint . (flat config, TS/React hooks)
npm test            # vitest run (7 files / 63 tests)
npm run build       # vite production build
npx cap sync android # verify Capacitor assets sync (optional locally)
```

## Current gate status (executed locally in this environment)

| Gate | Result | Evidence |
|---|---|---|
| Typecheck | PASS (0 errors) | `npx tsc --noEmit -p tsconfig.app.json` |
| Lint | PASS (0 errors/warnings) | `npx eslint .` |
| Unit tests | PASS 63/63 (7 files) | `npx vitest run` (~2.7–5.2 s) |
| Build | PASS, warnings only (chunk > 500 KB) | `npx vite build` (~17 s): index 1.05 MB / 287 KB gz, rapier 2.06 MB / 766 KB gz, CSS 28.6 KB |
| Capacitor sync | PASS | `npx cap sync android` copied dist into android assets |
| GitHub Actions APK build | NOT YET RUN | workflow authored, repo not yet pushed |
| Browser / device manual QA | NOT RUN | checklist in docs/editor/EDITOR_TEST_PLAN.md |
| GPU benchmarks | NOT COLLECTED | template in docs/rendering/RENDER_BENCHMARKS.md |

## Test coverage map

| Area | Test file | # tests |
|---|---|---|
| Event bus, time step, math/quality (phase 2) | `src/engine/__tests__/*` (26 legacy tests across 4 files) | 26 |
| Physics, nav, AI/FSM, input, audio, scripts, PlayerController | `src/engine/__tests__/gameplay.test.ts` | 16 |
| Asset store, glTF import, `.nexora` archive | `src/engine/__tests__/content.test.ts` | 8 |
| sceneOps, History, quality tiers, i18n, templates/validation | `src/editor/__tests__/editor.test.ts` | 13 |
| **Total** | 7 files | **63** |

## Definition of done for a release

1. All gates above PASS; CI green.
2. Manual checklist on at least one physical Android device (editor + Play) — recorded with device/OS/WebView in `docs/testing/CROSS_PLATFORM_DEVICE_MATRIX.md`.
3. Known issues reviewed (`docs/release/KNOWN_ISSUES.md`), release checklist (`docs/release/RELEASE_CHECKLIST.md`) completed.
4. No secrets/keystores tracked (`git ls-files | grep -E 'jks|keystore|keystore.properties|\.env'` empty).
5. Version bumped in `package.json` + `android/app/build.gradle`; changelog updated.

## Non-blocking warnings acknowledged

- Vite chunk-size warning (Three.js eager in main bundle; Rapier lazy chunk 2 MB).
- Some UI strings English-only (translation coverage test only validates all *keys* exist).
- Accessibility gaps (focus trap in sheets, small swatches) tracked in `docs/editor/ACCESSIBILITY.md`.
