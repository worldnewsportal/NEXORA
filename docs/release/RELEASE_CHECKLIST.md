# Release Checklist — NEXORA Studio (Phase 9)

Status legend: ☑ executed locally · ☐ not executed here (CI/device)

## A. Source & secrets
- ☑ `.gitignore` excludes `node_modules/`, `dist/`, `android/app/src/main/assets/public/`, build dirs, `*.jks`, `*.keystore`, `keystore.properties`, `.env*`.
- ☐ `git ls-files` contains no secrets/keystores (run after push; nothing secret exists locally).
- ☐ GitHub repo description/licence chosen; `LICENSE` file added if publishing.

## B. Automated gates (local = executed)
- ☑ `npm run typecheck` → 0 errors
- ☑ `npm run lint` → clean
- ☑ `npm test` → 63/63
- ☑ `npm run build` → dist/ produced (index 1.05 MB/287 KB gz; rapier 2.06 MB/766 KB gz lazy; CSS 28.6 KB)
- ☑ `npx cap sync android` → assets copied

## C. Versioning & docs
- ☐ Bump `package.json` version + Android `versionCode`/`versionName` (Capacitor defaults currently).
- ☑ `docs/release/CHANGELOG.md` created (Phase 10 entry).
- ☑ `docs/FINAL_PROJECT_STATUS.md`, Phase 1–10 reports present.
- ☑ Docs state exact tool versions and honest IMPLEMENTED / NOT TESTED / BLOCKED labels.

## D. CI & artifacts
- ☐ Push to GitHub `main`; workflow **Android APK (NEXORA Editor)** green (first run NOT YET OBSERVED).
- ☐ Download artifact `nexora-studio-debug-apk` → `app-debug.apk`; inspect contents (`unzip -l`).
- ☐ (Optional release) 4 signing secrets configured → artifact `nexora-studio-release` has `app-release.apk` + `app-release.aab`; CI cleanup step ran; keystore not in artifact.
- ☐ iOS IPA: NOT POSSIBLE here (**BLOCKED** — macOS/Xcode). Plan in `docs/platforms/IOS_BUILD_GUIDE.md`.
- ☐ Standalone game exports: **NOT IMPLEMENTED** (documented route only).

## E. Physical Android device QA (editor APK) — NOT YET DONE
- ☐ Install APK (allow unknown sources), launch, confirm label/icon `NEXORA Studio`.
- ☐ Offline launch (airplane mode) works; seeded project/editor visible; no placeholder.
- ☐ Viewport touch: orbit, pinch zoom, two-finger pan, tap select, gizmo drag; portrait + landscape.
- ☐ Add primitive/empty; inspector edits; undo/redo; coalescing slider drag.
- ☐ Import `.glb` via system picker; stats shown; add model to scene; image thumbnail; audio listed.
- ☐ Save/reopen project; kill app and reopen → project persists; autosave + `pagehide`.
- ☐ Export `.nexora`, re-import in new project; corrupt file rejected with toast.
- ☐ Play: Wasm loads; joystick/jump/run; audio after gesture; shards; sentry chase/caught; victory & game over; pause/resume/restart/exit.
- ☐ Quality tiers in Play + editor; profiler numbers plausible; export benchmark report.
- ☐ English/العربية switch (RTL), left-handed joystick.
- ☐ Background/foreground: auto-pause; return resumes; hardware back button behavior noted (known gap).
- ☐ Long session 10–15 min: thermal/FPS/battery notes; memory via `chrome://inspect` if available.
- ☐ Record device, SoC, OS, WebView version, results in `docs/testing/CROSS_PLATFORM_DEVICE_MATRIX.md` + `docs/rendering/RENDER_BENCHMARKS.md`.

## F. Web release (optional static hosting)
- ☐ `dist/` deployed over HTTPS; CSP headers configured (open hardening item); SW cache version bumped on change.
- ☐ Smoke test in Chrome desktop + mobile + Firefox/Safari as available.

## G. Sign-off
- ☐ Known issues reviewed/accepted (`KNOWN_ISSUES.md`).
- ☐ Tag `v0.x.y` and attach artifacts.
