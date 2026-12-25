# Threat Model

Scope: NEXORA editor app (web + Android WebView shell), engine SDK, imported project/asset files, CI release pipeline. No server/backend, no accounts.

## Assets to protect

- User projects and assets (local on device) — confidentiality/integrity/availability.
- Signing keys and CI secrets (GitHub Secrets; never in repo).
- Integrity of the editor/game binary delivered to users.
- Device/browser resources (no excessive CPU/memory, no code execution from untrusted files).

## Trust boundaries & threats

| # | Threat | Vector | Mitigation (implemented) | Residual / status |
|---|---|---|---|---|
| T1 | Code execution from downloaded project | `.nexora`/project JSON/asset file containing scripts or JS | No interpreter/`eval`/`new Function`; scripts compiled at build time (TS modules); components are typed data read with fallbacks; glTF parsed as data (`basePath ''` → embedded resources only, no network fetch) | Low. Trusted developer TS is by definition trusted. |
| T2 | Zip Slip / archive entry traversal | malicious entry names in `.nexora` | `archive.ts` validates every entry name: no leading `/`, no `..` segments, size/entry limits (512 entries, 160 MB declared+actual), only expected entries read; extras ignored | Low — tested (`content.test.ts`). |
| T3 | Zip bomb / memory exhaustion | huge entries / many entries | Limits on entry count and uncompressed size, checked against declared sizes before reading; per-asset 40 MB cap on import | Partial: 40 MB glTF decode can still spike GPU/CPU memory (user-initiated). |
| T4 | Malformed JSON / schema confusion | corrupt `project.json` / manifest | `validateProjectBundle` (kind, formatVersion, engineRange, projectId pattern, sceneIds/startupSceneId, quality, assetRegistry shape); project load rejects invalid bundles; `readProjectArchive` wraps JSON errors | Low — tested (invalid archive cases). |
| T5 | Malicious glTF (huge textures/geometry/deep node graph) | imported `.glb/.gltf` | Structural GLB header check, size limit; GLTFLoader parsing is the main defense | **Not fuzzed/audited.** Three.js/GLTFLoader vulnerabilities are inherited from dependency; keep dependencies updated. |
| T6 | Script infinite loop / exception | buggy TS game script | Exceptions caught per hook, logged, script disabled after 5 errors; timers isolated; no path to loops inside engine except script's own code | Infinite loops in trusted developer TS still hang the frame (no sandbox worker) — accepted for v1. |
| T7 | Script escaping its context | script accessing DOM/storage/network | `ScriptContext` is a narrow Proxy; scripts are trusted build-time TS modules so authoring access is not a boundary | Documented explicitly. |
| T8 | Storage quota exhaustion / data loss | many assets/projects, WebView data cleared | Save errors surfaced as toasts; export `.nexora` backups; limits | No automated quota recovery; clearing app data deletes projects (documented). |
| T9 | Signing key leakage | committing keystore/secrets | `.gitignore` rules, CI cleanup step, secrets only via GitHub Secrets, never printed | Dependent on user hygiene; debug APK uses ephemeral key. |
| T10 | Supply chain | npm dependencies | package-lock committed; Capacitor/Three/Rapier/fflate pinned via lockfile | No SCA/`npm audit` gate in CI yet (should add). |
| T11 | WebView bridge abuse | JS → native plugin calls | No custom Capacitor plugins added; default Capacitor bridge only; no remote content loaded (`androidScheme https`, local assets) | Low; re-evaluate when adding native plugins. |
| T12 | XSS in UI | project/asset names rendered | React escapes text; no `dangerouslySetInnerHTML`; archive names only shown as text | Low. |
| T13 | CSP missing | web build | No CSP meta/header set (inline scripts/styles + blob/wasm require tuning) | **Open hardening item** for hosted web builds (set CSP + `Cross-Origin-Opener-Policy` etc. at host). |
| T14 | Remote content / telemetry | app code | App makes no network requests; no analytics | Verified by code inspection only (no runtime network trace). |
| T15 | Local attacker modifying localStorage/IndexedDB | same-device/same-origin | All loaded data validated (project bundle, JSON parse try/catch) | Validation relies on same schema checks as archives. |

## Out of scope

Multi-user collaboration, server-side build farm, DRM, anti-cheat, native memory corruption in WebView/WASM (patched upstream), physical device access.

## Security verification status

- **Tested (unit):** T2/T3/T4/T12 logic via `content.test.ts` (path traversal, absolute path, >512 entries, missing parts/assets, wrong format, malformed JSON, invalid bundle export, duplicate detection); script error isolation via `gameplay.test.ts`.
- **NOT tested:** fuzzing, dependency CVE audit, CSP enforcement, WebView security settings on device, penetration test.
