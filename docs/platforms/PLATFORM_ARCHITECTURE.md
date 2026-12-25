# Platform Architecture (Phase 8)

**Honest baseline:** NEXORA is a **TypeScript/JavaScript runtime** (Three.js + Rapier WASM) running inside a browser engine (WebView on Android, WKWebView on iOS, desktop/mobile browsers on Web). Capacitor is a **native Android/iOS shell hosting web technologies** — it does not make Three.js a native C++ engine. There is no native renderer.

```
┌──────────────────────────── NEXORA Editor (Android APK — mandatory editor host) ───────────────────────────┐
│ Capacitor 9 Android shell (Java/Kotlin Activity, WebView, safe areas, lifecycle)                            │
│   └─ bundled offline dist/ (React editor + Three.js viewport + engine SDK + Rapier WASM chunk)              │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
                       │ shares exactly the same web bundle (dist/)
                       ▼
┌── Web (browser/PWA) ──┐   ┌── Android game export ──┐   ┌── iOS game export ──┐
│ same editor/runtime   │   │ NOT IMPLEMENTED yet:    │   │ NOT IMPLEMENTED yet: │
│ served over HTTP(S)   │   │ separate game APK/AAB   │   │ separate game IPA    │
│ PWA service worker    │   │ route documented below  │   │ requires macOS/Xcode │
└───────────────────────┘   └─────────────────────────┘   └──────────────────────┘
```

## Layers

| Layer | Location | Role |
|---|---|---|
| Engine SDK | `src/engine/**` (exported via `src/engine/index.ts` as `@/engine`) | Engine loop, time, events, scene schema, project format/validate/store, `.nexora` archive, render adapters/tiers, input, audio, physics (Rapier), navigation, FSM, ScriptSystem, assets, glTF import, animation |
| Editor app | `src/editor/**` + `src/App.tsx` + `src/main.tsx` | React 18 + Tailwind touch-first editor shell and Three.js viewport (`ViewportRenderer`) |
| Game runtime | `src/runtime/**`, `src/samples/scripts.ts` | `PlaySession` (Rapier arena runtime), `GameOverlay` HUD, templates (`starter`/`area`→`arena`/`empty`) |
| Packaging | `capacitor.config.ts`, `android/**`, `.github/workflows/android.yml` | Android shell + CI build |
| PWA | `public/sw.js`, `public/manifest.webmanifest`, `src/pwa.ts` | Offline shell caching for production web builds |

## What runs where

- **WebView (Android):** everything — React UI, DOM/CSS, JS bundle, WebGL 2 context, WASM (Rapier). Asset blobs stored in WebView IndexedDB; projects in WebView `localStorage`.
- **Native (Android shell):** only Capacitor's host Activity/WebView container, app id/icon/label, Android lifecycle, and file-picker bridge when a plugin is added. No custom native modules or Java plugin code exist yet; file import uses HTML `<input type="file">` inside the WebView (works with Android's system picker via Capacitor's WebChromeClient).
- **GPU rendering:** WebGL 2 through Chromium System WebView on Android, WebKit/WebGL 2 on Web, WebGL 2 on iOS WKWebView (iOS 15+). WebGPU is detected only (see `docs/rendering/WEBGPU_STATUS.md`).
- **Platform APIs:** currently none beyond browser APIs (file input, localStorage, IndexedDB, WebAudio, fullscreen/orientation not used). Native plugins would be added only behind explicit boundaries in the engine/platform layer.

## Why Capacitor

- One shared TypeScript codebase and web bundle across editor host and web; fastest route to a maintainable, offline, installable Android editor APK.
- No NDK/C++ toolchain needed; CI builds on stock Ubuntu runners with Android SDK + JDK.
- Limits (documented in `CAPACITOR_BOUNDARIES.md`): no native renderer, WebView GPU/memory behavior varies by device, WASM parse time on launch, no background execution, iOS requires macOS/Xcode. A native engine (Unreal/Unity/Godot) would be a different project; not chosen.

## Editor APK vs game export (critical distinction)

- **NEXORA Editor APK** (this repo's Capacitor app): the authoring tool. Ships editor UI, viewport, assets, scripts reference, Play mode.
- **Exported game APK/AAB/IPA:** a separate standalone deliverable containing only the game runtime + one project bundle, without the editor UI. **Not implemented as an automated export pipeline yet.** `PlaySession` is the runtime seed. `docs/platforms/ANDROID_BUILD_GUIDE.md` §"Game export" describes the concrete route (second Capacitor project / Gradle flavor configured with `NEXORA_TARGET=game`, bundling a `.nexora` or `dist/` runtime) and honest current state.
