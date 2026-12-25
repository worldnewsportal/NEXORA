# Cross-Platform Test Matrix

**Reality check:** in this session only Node/jsdom logic tests (Vitest, 63 tests) and the production build were executed. **No browser, Android device, emulator, or iOS device/simulator was physically tested.** Every row below is therefore *NOT TESTED* unless marked *unit-verified logic*.

## Shared checks expected on every target

| Check | Web | Android (APK) | iOS | Status here |
|---|---|---|---|---|
| Install / startup / scene load | ☐ | ☐ | ☐ | NOT TESTED |
| Touch/pointer input, joystick, jump/run | ☐ | ☐ | ☐ | Logic unit-tested (InputManager); device NOT TESTED |
| Audio activation after gesture | ☐ | ☐ | ☐ | Logic unit-tested with fake context; real audio NOT TESTED |
| Pause/resume, background/foreground | ☐ | ☐ | ☐ | NOT TESTED |
| Orientation portrait ↔ landscape, safe areas | ☐ | ☐ | ☐ | NOT TESTED |
| Save/reopen project, recovery after kill | ☐ | ☐ | ☐ | Logic tested (ProjectStore); browser NOT TESTED |
| Asset import (glb/image/audio) + persistence | ☐ | ☐ | ☐ | Parser/archive logic tested; picker/IndexedDB NOT TESTED |
| Long-session memory & thermal stability | ☐ | ☐ | ☐ | NOT TESTED |
| WebGL context loss/recovery | ☐ | ☐ | ☐ | Handler implemented; NOT TESTED |

## Target matrix template

### Web
| Browser / version | OS | GPU / backend | Result |
|---|---|---|---|
| Chrome ≥ 113 (desktop) | _not tested_ | WebGL 2 | NOT TESTED |
| Firefox ≥ 115 | _not tested_ | WebGL 2 | NOT TESTED |
| Safari ≥ 16.4 | macOS/iOS | WebGL 2 | NOT TESTED |
| Chrome Android ≥ 113 | Android 8–16 | WebGL 2 | NOT TESTED |

### Android
| Tier | Example devices | Android / System WebView | Expected profile | Result |
|---|---|---|---|---|
| Low (≤4 GB RAM, 720p) | 2020–2022 budget phones | 9–13 / WebView 110+ | `low` | NOT TESTED |
| Mid (6–8 GB, 1080p) | 2022–2024 midrange | 12–15 / WebView 120+ | `balanced` | NOT TESTED |
| High (8–12 GB, 120 Hz) | 2024–2026 flagships | 14–16 / WebView 130+ | `high` (or lower if FPS dips) | NOT TESTED |

Record for each run: exact model, SoC, GPU, OS build, Android System WebView version, APK version/commit, tier, orientation, session duration, ambient/thermal notes, FPS/frame ms/p95 (from profiler/report JSON), memory (DevTools), failures.

### iOS
| Device | iOS | Result |
|---|---|---|
| iPhone (A12+, iOS 15+) | _not tested_ | BLOCKED — requires macOS/Xcode to build; NOT TESTED |

**Never infer iOS or physical-device success from Node tests or a web build.**
