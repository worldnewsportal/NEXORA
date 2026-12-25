# iOS Build Guide — **BLOCKED / NOT TESTED** on this Android/Termux machine

iOS build, archive, signing and IPA packaging require **macOS with Xcode** (Apple toolchain, simulators, signing certificates/provisioning profiles). This was not available and **no iOS artifact was produced or tested**.

## Exact reproduction steps (on a Mac or macOS CI runner)

```bash
npm ci
npm run build
npx cap add ios          # generates ios/App (Capacitor 9, SPM/CocoaPods workflow)
npx cap sync ios
npx cap open ios         # Xcode: set Team/Bundle ID, signing, icons, launch storyboard
```

or via CLI/CI:

```bash
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release \
  -archivePath build/NexoraStudio.xcarchive archive
xcodebuild -exportArchive -archivePath build/NexoraStudio.xcarchive \
  -exportOptionsPlist ios/ExportOptions.plist -exportPath build/
```

- Requires macOS 14+/15+, Xcode 16+, an Apple Developer account for device/release signing, and CocoaPods or SPM resolution (Capacitor 9 uses SPM by default).
- WKWebView requirements: iOS 15+ for WebGL 2 (Capacitor 9's minimum iOS deployment target applies). Use `viewport-fit=cover` + safe-area insets (already in CSS), test audio unlock after a user gesture (WKWebView blocks autoplay).
- An iOS **game** export is a separate app with the game runtime entry (see `ANDROID_BUILD_GUIDE.md` §Game export) and its own bundle id.

## Environment limitation

- Cannot be run locally from Termux. Do not expect iOS IPA generation on an Android phone.
- Status: **BLOCKED (no macOS/Xcode) / NOT TESTED**.
