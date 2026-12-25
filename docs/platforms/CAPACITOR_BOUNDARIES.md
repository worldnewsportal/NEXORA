# Capacitor Boundaries

Capacitor 9 is used as a **packaging bridge**: it wraps the Vite `dist/` web bundle in a native Android shell (Java `BridgeActivity` + Chromium System WebView). It is a native Android application shell hosting web technologies, not a native engine.

## What Capacitor handles

- Android app packaging (manifest, icon, label, applicationId), WebView creation, loading local files from `android/app/src/main/assets/public/`.
- Native→web lifecycle bridge (`@capacitor/app` style events; plugins can be registered in `capacitor.plugins.json`).
- File picking: HTML `<input type="file">` works via the WebView's file chooser; Capacitor's BridgeWebChromeClient forwards it to Android's system picker (content URIs handled by WebView).

## What is NOT bridged/available out of the box

- Direct filesystem paths (no File System Access API in Android WebView); large files come through the file input as `File`/`ArrayBuffer`.
- Custom native plugins — none added. Future native needs (share, document picker persistence, battery/thermal APIs, background builds) require a Capacitor plugin written in Java/Kotlin + TS wrapper, registered behind `src/engine/platform/platform.ts` abstractions.
- `localStorage`/IndexedDB live inside WebView app storage; clearing app data deletes projects/assets. "Clear cache" behavior varies by WebView; backups via `.nexora` export are the reliable path.
- Service worker is skipped inside the native shell (`src/pwa.ts` checks `Capacitor.isNativePlatform()`); assets are already local.

## GPU / rendering path

- WebGL 2 context inside System WebView (Chromium). Hardware acceleration must stay enabled (default). WebGPU not used.
- First Play enters loads the Rapier WASM chunk (~2.06 MB) from local assets; WASM compile time depends on WebView V8 and CPU.
- Two canvases (editor viewport + Play canvas) can co-exist briefly during transition; Play disposes its renderer on exit.

## App lifecycle

- `@capacitor/app` back-button handling is not wired yet: Android hardware/gesture back exits or leaves the app rather than closing sheets/Play. Recommended next step: register `App.addListener('backButton', ...)` dispatched to editor UI state.
- Pause/resume relies on `document.visibilitychange` (engine `pauseOnHidden`, Play auto-pause). This is not equivalent to Android foreground service/background execution — the game pauses in background.
- Screen orientation: not locked; editor supports portrait/landscape via CSS; `GameOverlay` joystick is fixed-position (works in both orientations but not orientation-specific polish).
- Soft keyboard: HTML inputs rely on WebView adjustResize behavior; project-name input at 14 px may trigger zoom on some WebViews (should use ≥16 px). **NOT TESTED on device.**

## Storage limits

- WebView storage quota behaves like Chrome (IndexedDB typically a share of free disk; `localStorage` ~5–10 MB per origin). Assets in IndexedDB (limit 40 MB/file, archive limit 160 MB expanded) — no automatic quota handling UI beyond error toasts. **NOT TESTED.**
