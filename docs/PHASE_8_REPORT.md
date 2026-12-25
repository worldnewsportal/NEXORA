# NEXORA — Phase 8 Report

Phase: 8 of 10 — Cross-platform build, export, packaging, offline, validation
Date: 2026-12-25

## Implemented in repo
- **Capacitor 9 Android shell**: installed `@capacitor/core`, `@capacitor/android`, `@capacitor/cli` (9.2.1); `capacitor.config.ts` (`appId com.nexora.studio`, `appName NEXORA Studio`, `webDir dist`, `androidScheme https`, `allowMixedContent false`); ran `npx cap add android` → `android/` Gradle project (AGP 9.4.1, Gradle 9.8.2, compile/targetSdk 37, minSdk 26), `npx cap sync android` verified (copies `dist` + `capacitor.config.json`).
- **Signing guard**: `android/app/build.gradle` release signing only activates if `android/keystore.properties` exists (git-ignored, not in repo); `.gitignore` + `android/.gitignore` exclude keystores/properties/local.properties/build outputs/copied assets.
- **CI workflow** `.github/workflows/android.yml`: Node 24, Temurin JDK 21, Android SDK setup (+ platform 37 & latest build-tools), `npm ci`, typecheck, lint, test, build, `cap sync android`, `./gradlew assembleDebug`; uploads `nexora-studio-debug-apk`; when secrets `ANDROID_KEYSTORE_BASE64/PASSWORD/ALIAS/KEY_PASSWORD` exist → `assembleRelease bundleRelease`, uploads `nexora-studio-release`, always cleans keystore files.
- **Offline-first**: PWA manifest `public/manifest.webmanifest`, icon `public/icon.svg`, service worker `public/sw.js` (shell precache, navigation network-first with cache fallback, hashed assets cache-first), `src/pwa.ts` registers only in production web builds and skips native Capacitor shell; `index.html` links manifest/apple-touch-icon.
- **Docs**: `docs/platforms/PLATFORM_ARCHITECTURE.md`, `WEB_BUILD_GUIDE.md`, `ANDROID_BUILD_GUIDE.md`, `IOS_BUILD_GUIDE.md`, `CAPACITOR_BOUNDARIES.md`, `OFFLINE_AND_STORAGE.md`, `docs/testing/CROSS_PLATFORM_DEVICE_MATRIX.md`, `docs/release/RELEASE_AND_SIGNING.md`, `docs/GITHUB_ACTIONS_ANDROID.md` (step-by-step GitHub linking + secrets).
- **Build verified locally**: `npx vite build` succeeds — index 1.05 MB (287 KB gz), Rapier lazy chunk 2.06 MB (766 KB gz), CSS 28.6 KB; `npx cap sync android` success; typecheck/lint/tests 63/63 pass.

## Deliverables not produced (honest)
- **Android APK/AAB**: no Android SDK/Gradle/aapt2/apksigner in Termux; local APK build deliberately abandoned at user's request ("use GitHub only"). CI run pending repo push. **NOT YET BUILT.**
- **iOS**: requires macOS/Xcode — **BLOCKED / NOT TESTED**; exact Xcode/CI steps documented.
- **Standalone game APK/AAB/IPA export pipeline**: not implemented; runtime-only entry + separate Capacitor app/flavor + CI route documented in `ANDROID_BUILD_GUIDE.md`. Editor APK and game APK are distinct deliverables; no confusion made.
- **Device/browser runtime validation**: not executed (no GPU/browser automation/adb here). Only web build output verified.

## Known gaps recorded
No service worker offline reload test; no CSP; back-button handling not wired; PWA cache version manual; `@supabase/supabase-js` remains from the starter dependencies (unused by app code).
