# NEXORA — Initial Risk Register

Status: **Phase 1**. Reviewed at the end of every phase; new risks added, stale risks retired.
Date: 2026-12-25

Scale: Likelihood (L) and Impact (I) — Low / Medium / High. Status: open / mitigated / accepted.

| # | Risk | L | I | Mitigation / response | Status |
|---|---|---|---|---|---|
| R1 | **WebGPU unavailable in Android WebView** for the editor APK and exported games, limiting the WebGPU path on the mandatory editor platform | High | Medium | WebGL 2 is the baseline (D2); WebGPU strictly capability-detected; per-device probe recorded; no feature depends on WebGPU alone | Accepted by design |
| R2 | **WebView memory pressure kills the editor or play mode** on low/mid-range devices (lower ceilings than native apps; unpredictable GC) | Medium | High | Memory budgets as hypotheses; stats overlay to observe heap; asset size warnings; quality tier Low; recovery via autosave | Open — measure in Phase 2/4/6 |
| R3 | **Rapier physics too costly on target devices** (bundle size up to ~1.65 MB gzip; unknown step time on weak CPUs) | Medium | Medium | Lazy-loaded opt-in component behind adapter (D5); benchmark protocol includes physics step-time tests; adapter allows swap | Open — decide after measurement |
| R4 | **On-device Android game export proves infeasible** (Gradle/Android toolchain memory/storage limits on a phone) | Medium | Medium | Honest boundary reporting (X-03): document exact failing step, provide remote CI fallback clearly labeled as remote; never present remote as local | Open — Phase 8 |
| R5 | **Touch editing complexity**: scene/gizmo/script editing may be unusable or exhausting on a phone, undermining the core product promise | Medium | High | Touch-first requirements in the requirements doc (48 dp targets, undo everywhere, keyboard handling); early real-device usability testing in Phase 3/4 | Open |
| R6 | **No test device available during development** → unverified claims creep into docs/releases | Medium | High | Honesty rules: `unverified` labels mandatory; benchmark protocol requires environment records; user to supply device/model for the low/mid-range profile | Open |
| R7 | **Security: script execution surface** — the TypeScript scripting pipeline must never become arbitrary untrusted-code execution | Low | High | D10: no runtime execution of untrusted code; compilation constrained to the SDK surface; detailed sandbox design before any sharing/untrusted-project feature | Open — design before Phase 5 |
| R8 | **Project format churn** breaking saved projects as features land | Medium | Medium | Versioned format + deterministic serialization + migrations from first implementation (R-01, D8) | Mitigated by design |
| R9 | **Editor/game bundle bleed** — editor code leaking into exported games (size, security) | Medium | Medium | N-07 separation enforced by build design; export reports list bundle contents | Open — enforce in Phase 7 |
| R10 | **WebGPURenderer immaturity** — features/performance regress between Three.js releases | Medium | Low | Pin and record Three.js version per release; capability probe reports backend; WebGL 2 fallback; upgrade deliberately with per-scene validation | Open |
| R11 | **Thermal throttling** makes sustained 30/60 FPS targets unreachable in long sessions | Medium | Medium | Targets defined with thermal-state recording; tier auto-downgrade path; long-run tests in protocol | Open — measure |
| R12 | **Single-developer phone workflow** (development from Android without PC) slows the build itself (no desktop IDE/Android Studio locally) | High | Medium | Phone-friendly repo workflows; remote CI for builds that cannot run on-device; honest labeling of what requires external tooling | Open |

## Review log

- 2026-12-25 — Initial register created (Phase 1).
