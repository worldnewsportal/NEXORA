# NEXORA Studio — Touch-First 3D Game Engine & Editor

> **Status (2026-12-25):** Phase 10 integration complete in source. The web editor, Play mode, physics, scripting SDK, project archive and tests run locally. The **Android APK is built only in GitHub Actions** (workflow authored, first CI run not yet observed). **iOS build/signing is BLOCKED** here (requires macOS + Xcode). No AAA claims — see [docs/FINAL_PROJECT_STATUS.md](docs/FINAL_PROJECT_STATUS.md) for the honest implemented / tested / unverified / blocked matrix.

**البدء السريع:** شغّل المحرر محليًا بالأمر `npm run dev -- --host 127.0.0.1 --port 5173` ثم افتح `http://127.0.0.1:5173/`. لبناء APK استخدم GitHub Actions — الشرح خطوة بخطوة في [docs/GITHUB_ACTIONS_ANDROID.md](docs/GITHUB_ACTIONS_ANDROID.md).

---

## What ships

| Part | Status | Notes |
|---|---|---|
| Web editor (React + Three.js viewport) | Implemented, unit-verified logic | Touch-first UI, hierarchy, inspector, assets, scripts library, console/diagnostics, projects, undo/redo, autosave, EN/AR (RTL), quality tiers |
| Play mode (Rapier 3D WASM + scripts) | Implemented, logic + physics unit-tested | Third-person arena demo: collect 5 shards, jump/sprint, patrol→chase→search sentry, audio feedback, HUD, profiler |
| SDK (`@/engine`) | Implemented, 63 unit tests | Engine core, scene/project format, rendering adapter, input, audio, physics adapter, navigation, FSM, scripts, assets, archive, quality |
| Android editor APK | **Workflow ready — not yet built/verified** | Capacitor 9 WebView shell (`android/`) + GitHub Actions `.github/workflows/android.yml`; debug APK auto-built, signed release APK+AAB when secrets exist |
| iOS | **BLOCKED / NOT TESTED** | Needs macOS/Xcode for build & signing; no iOS native project generated here |
| Exported standalone game APK/AAB | **Not implemented** | Play mode runs inside the editor app; export pipeline design is in [docs/platforms/OFFLINE_AND_STORAGE.md](docs/platforms/OFFLINE_AND_STORAGE.md) |

## Run locally (Termux / desktop)

```bash
cd ~/Nexora
npm install
npm run dev -- --host 127.0.0.1 --port 5173   # open http://127.0.0.1:5173/
npm test          # vitest: 7 files, 63 tests
npm run typecheck # tsc --noEmit
npm run lint      # eslint .
npm run build     # vite build → dist/
npm run cap:sync  # build + copy dist into the Capacitor Android project
```

Local verified tool versions: Node `v24.22.3`, npm 12.x, Vite 7.3.7, TypeScript 5.5.3, Vitest 5.1.2, Three.js 0.188, Rapier `@dimforge/rapier3d-compat` 0.14.0, fflate 0.8.2, Capacitor 9.2.1, OpenJDK 17.0.21.1 (JDK present, **no Android SDK/Gradle locally** — APK builds happen on GitHub runners with JDK 21).

## Using the editor

1. **Projects** (logo button, top-left): create from templates (`Neon Starter`, `Playground Arena`, `Empty`), open, delete, import/export `.nexora` archives (project JSON + asset blobs, zip).
2. **Viewport**: drag = orbit, pinch/wheel = zoom, two-finger drag = pan, tap = select. Gizmo buttons cycle Move → Rotate → Scale; magnet = snapping; crosshair = focus; video = reset camera.
3. **Hierarchy**: add shapes (box, sphere, torus, octahedron, cone, empty), search, duplicate, delete. Select to edit.
4. **Inspector**: rename, parent (cycle-safe), transform sliders, shape, color palette/custom color, material (metalness, roughness, emissive, opacity, wireframe, double-sided, spin), physics body (static/dynamic/kinematic, box/sphere/capsule collider, size, friction, restitution, sensor), add/remove physics, enable/disable entity.
5. **Assets**: import `.glb`/`.gltf` (validated + stats), images, audio; stored in IndexedDB, content-hashed for duplicate detection, referenced by scene entities; image thumbnails.
6. **Play**: runs the arena runtime built from the active scene's meshes and physics components. On-screen: joystick, JUMP/RUN, drag to orbit camera, pause/resume/restart, quality switch, profiler overlay (FPS, frame ms, p95, physics ms, script ms, draw calls, triangles, geometries, textures, pixel ratio, JS heap). Keyboard on non-touch: WASD/arrows, Space jump, Shift sprint, E interact.
7. **Console**: structured logs, renderer capabilities (WebGL 2 / WebGPU detection), live viewport stats, export `.nexora` and benchmark JSON report.
8. **Settings**: English/العربية with RTL direction, quality tier (`low`/`balanced`/`high`/`experimental`, default = device recommendation), left-handed joystick, profiler overlay toggle.
9. **Safety**: undo/redo (`Ctrl/Cmd+Z`, `Shift+Z`/`Y`), autosave after 2.5 s idle, save on page hide, unsaved-changes prompt, `.nexora` import validation (path traversal, entry count, size limits, referenced asset checks), recovery via projects list.

## Repository layout

```
src/
  engine/        SDK: core, scene, project (+archive), render, input, audio, physics,
                 navigation, ai, script, assets, platform — public exports in engine/index.ts
  editor/        React editor: Editor.tsx, viewport.ts (Three.js), panels, sheets,
                 sceneOps, history, i18n, modelProvider, templates (runtime/templates.ts)
  runtime/       PlaySession.ts (Rapier arena runtime), GameOverlay.tsx, templates.ts
  samples/       TypeScript game scripts (PlayerController, SentryAI) + library source
  pwa.ts         offline service-worker registration for production web builds
public/          icon.svg, manifest.webmanifest, sw.js
android/         Capacitor 9 native shell generated via `npx cap add android`
.github/workflows/android.yml   GitHub Actions: tests → dist → debug APK → optional signed release
docs/            phase 1–10 documentation (start with FINAL_PROJECT_STATUS.md)
```

## Security & honesty notes

- Game scripts are **TypeScript compiled at build time** against the SDK; downloaded project files never contain executable code and are never `eval`'d. Script context is a narrow proxy (entity handle, input, physics raycast, audio, UI events, timers).
- `.nexora` / asset uploads are untrusted data: validated sizes, entry names, JSON schema, glTF header/structure; limits documented in [docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md).
- Signing keystores and passwords live only in GitHub Secrets; `*.jks`, `keystore.properties` are git-ignored and cleaned up after CI.
- No analytics, no accounts, no telemetry; everything persists in localStorage + IndexedDB on device.
- WebGPU is **detected only**; WebGL 2 is the only rendering backend. Quality tiers are hypotheses until device benchmarks exist (none collected here).

## Documentation map

- [Final status](docs/FINAL_PROJECT_STATUS.md) · [Phase 2 report](docs/PHASE_2_REPORT.md) · Phase 3–10 reports in `docs/PHASE_*_REPORT.md`
- [GitHub Actions & Android linking guide](docs/GITHUB_ACTIONS_ANDROID.md) · [Release checklist](docs/release/RELEASE_CHECKLIST.md) · [Known issues](docs/release/KNOWN_ISSUES.md)
- Rendering: [pipeline](docs/rendering/RENDERING_PIPELINE.md) · [Android performance](docs/rendering/ANDROID_PERFORMANCE_GUIDE.md) · [WebGPU status](docs/rendering/WEBGPU_STATUS.md) · [benchmarks](docs/rendering/RENDER_BENCHMARKS.md)
- Editor: [UX](docs/editor/EDITOR_UX.md) · [mobile interaction](docs/editor/MOBILE_INTERACTION.md) · [accessibility](docs/editor/ACCESSIBILITY.md) · [test plan](docs/editor/EDITOR_TEST_PLAN.md)
- Assets & gameplay: [assets](docs/assets/ASSETS_AND_MATERIALS.md) · [materials](docs/assets/MATERIALS.md) · [animation](docs/assets/ANIMATION.md) · [physics](docs/gameplay/PHYSICS.md) · [input](docs/gameplay/INPUT.md) · [audio](docs/gameplay/AUDIO.md) · [gameplay systems](docs/gameplay/GAMEPLAY_SYSTEMS.md)
- Scripting/UI/AI: [SDK](docs/scripting/SCRIPTING_SDK.md) · [script security](docs/security/SCRIPT_SECURITY_MODEL.md) · [UI system](docs/ui/UI_SYSTEM.md) · [navigation & AI](docs/navigation/NAVIGATION_AND_AI.md)
- Platforms & release: [web build](docs/platforms/WEB_BUILD_GUIDE.md) · [Android build](docs/platforms/ANDROID_BUILD_GUIDE.md) · [iOS build (BLOCKED)](docs/platforms/IOS_BUILD_GUIDE.md) · [platform architecture](docs/platforms/PLATFORM_ARCHITECTURE.md) · [Capacitor boundaries](docs/platforms/CAPACITOR_BOUNDARIES.md) · [offline/packaging](docs/platforms/OFFLINE_AND_STORAGE.md) · [device matrix](docs/testing/CROSS_PLATFORM_DEVICE_MATRIX.md) · [signing](docs/release/RELEASE_AND_SIGNING.md) · [profiler](docs/performance/PROFILER.md) · [threat model](docs/security/THREAT_MODEL.md) · [quality gates](docs/quality/QUALITY_GATES.md) · [changelog](docs/release/CHANGELOG.md)
