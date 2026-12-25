# Known Issues & Limitations (honest, no AAA claims)

## Build & platform
1. **Android APK not built/installed here** — requires the GitHub Actions workflow (first run pending) or an Android SDK environment. Status: workflow ready, artifact NOT YET VERIFIED.
2. **iOS**: no macOS/Xcode — iOS project/IPA not generated; BLOCKED/NOT TESTED.
3. **Standalone game export (APK/AAB/IPA) not implemented** — Play mode runs inside the editor app; export pipeline is documented design only.
4. **No device QA** — touch gestures, audio output, WebGL performance, safe areas, virtual keyboard, background lifecycle were not tested on hardware.
5. **No GPU benchmarks** — quality tiers are hypotheses; adaptive resolution untested on device.
6. **WebGPU detected only** — no WebGPU backend.
7. Bundle size: main JS ~1.05 MB minified; Rapier lazy chunk ~2.06 MB; first Play entry has WASM init pause (loading overlay shown).
8. Editor and Play briefly hold two WebGL contexts (editor paused) on low-end WebViews.
9. No CSP on hosted web build; no dependency vulnerability audit in CI.

## Editor UX / features
10. No script authoring editor in UI (Scripts panel is a read-only compiled library reference). Adding scripts requires TS + rebuild.
11. No scene-authored script component instantiation in Play; scripts are wired to demo actors (player, sentry).
12. No multi-select, drag-to-reparent, context menus, numeric transform inputs (sliders only), light theme, or custom keybinding editor.
13. Undo history in memory only (lost on reload), whole-scene snapshots capped at 60.
14. Some UI strings are English-only; Arabic test ensures key coverage and RTL direction, not full copy review.
15. Accessibility: no focus trap/Escape close in sheets, swatch buttons 36 px (< 44 px), joystick has no keyboard/touch-explore alternative; no TalkBack audit.
16. Android hardware back button not wired (may exit app instead of closing sheet/Play).
17. Project-name input text at 14 px may trigger iOS zoom (minor).
18. Storage: no quota-exceeded recovery flow; clearing app data wipes projects/assets (use `.nexora` export).

## Runtime / gameplay
19. Asset export manifest only stores `id,name,mimeType,sizeBytes,addedAt`; `hash` and `kind` are re-derived on project open (hash may be empty until re-import; duplicate detection across restarts relies on stored metadata lacking hash → duplicate check after reload is degraded).
20. `.gltf` external buffers/images are not fetched; use self-contained `.glb` or embedded data-URI `.gltf`. No Draco/KTX2/Meshopt decoders.
21. No texture compression, instancing, LOD, post-processing passes (`postProcessing` tier flag reserved), navmesh, or crowd AI.
22. Sentry navigation ignores dynamic crates as obstacles; crate physics bodies settle/stack but AI can walk through them visually.
23. Player is a dynamic sphere (no capsule character controller), no physical contact with sentry (distance check); coins/shards are runtime constructs not scene entities.
24. Some audio triggers (keyboard-only first input) may not unlock WebAudio until a tap occurs.
25. Archive import does not re-key asset ids (theoretical collision overwrite risk, no code execution).
26. Benchmark report stored only in memory until exported.
27. Animation: clip playback controller exists for glTF previews; no animation editor/timeline/blending; Play uses procedural spin for scene primitives only.
28. i18n: `format` interpolation support is minimal; some numbers/labels not localized.
