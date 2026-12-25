# Release & Signing

## Versioning

- App version lives in `package.json` (`version`) and Android `versionCode/versionName` in `android/app/build.gradle`. **Current build metadata:** see `package.json` + generated `android/app/build.gradle` (Capacitor default 1.0). Build manifest is not yet stamped into the web bundle at build time (future: Vite `define` with git SHA/version).
- `.nexora` project format: `PROJECT_FORMAT_VERSION = 1`, manifest `kind: 'nexora.project'`, `engineRange {min: 1, max: 1}` enforced by `checkCompatibility`/`validateProjectBundle`. Archive marker `nexora.archive/1`.

## Signing rules

- **Never commit** keystores (`*.jks`, `*.keystore`), `keystore.properties`, passwords, certificates, provisioning profiles, Apple p12/mobileprovision, API keys. `.gitignore` excludes them; `android/.gitignore` additionally ignores keystore files.
- Debug APK (CI): automatically signed by Gradle with the runner's ephemeral debug key. Fine for sideload testing; **not publishable**.
- Release APK/AAB (CI): enabled only when all four GitHub secrets are present:
  `ANDROID_KEYSTORE_BASE64` (base64 of the `.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
  Workflow writes `android/app/nexora-release.jks` and `android/keystore.properties` only for the build step, and removes them in an `if: always()` cleanup step. Secrets are never echoed.
- Store the keystore + credentials in a password manager/offline backup. Losing the keystore means you cannot update the app under the same identity on Play (unless Play App Signing key rotation applies).
- iOS: requires Apple Developer certificates/provisioning through Xcode/macOS (or `xcodebuild -exportArchive` with an `ExportOptions.plist`) — **BLOCKED here** (no macOS/Xcode). Never put p12/passwords in the repo; use CI secret stores.

## Release profiles

| Profile | How | Status |
|---|---|---|
| Web static | `npm run build` → deploy `dist/` on HTTPS | Build **verified locally**; deployment NOT TESTED |
| Android debug APK | GitHub Actions `android.yml` artifact `nexora-studio-debug-apk` | Workflow authored; **first CI run NOT YET EXECUTED** |
| Android release APK/AAB | Same workflow + 4 secrets → artifact `nexora-studio-release` | Authored; NOT TESTED |
| iOS IPA | macOS/Xcode steps in `docs/platforms/IOS_BUILD_GUIDE.md` | **BLOCKED / NOT TESTED** |
| Standalone game APK/AAB/IPA | Not implemented (design in `ANDROID_BUILD_GUIDE.md` §Game export) | **NOT IMPLEMENTED** |
| Editor APK (mandatory deliverable) | Same as Android debug/release above | Source + workflow ready; artifact **NOT YET BUILT/INSTALLED** |

## Post-build checks (to run on artifact)

- Debug install on device; launch; WebView loads bundled editor offline; splash/branding; app label `NEXORA Studio`.
- Verify package id `com.nexora.studio`, version, permissions (default Capacitor: INTERNET only; no storage permission required for WebView IndexedDB/file picker).
- Run manual checklist in `docs/editor/EDITOR_TEST_PLAN.md`.
