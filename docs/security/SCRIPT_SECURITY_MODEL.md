# Script Security Model (Phase 7)

## Trust boundaries

| Input | Trust | Handling |
|---|---|---|
| TypeScript in `src/` | Trusted (developer/CI) | Compiled by Vite, bundled. |
| `.nexora` archive / `project.json` | Untrusted data | JSON parsed, schema-validated (`validateProjectBundle`), size/entry limits, safe paths, asset presence checks. Never executed as code. |
| Asset files (gltf/glb/images/audio) | Untrusted data | Size cap, SHA-256 hashing, GLB header validation, glTF parsed by Three GLTFLoader as data; no external resource fetching (base path `''`); no plugins/extensions executed. |
| Imported project `settings`, component `data` | Untrusted data | Treated as values only; code paths read typed fields with fallbacks. |
| LocalStorage / IndexedDB | Local, same-origin | Read with try/catch + validation on load (`loadProject` validates bundle), settings loader clamps types. |

## Why downloaded projects cannot inject scripts

- Script components in scene data carry only a type tag (`script`) and a data bag; there is **no interpreter, no `eval`, no `new Function`, no dynamic `<script>`/module URL loading** anywhere in runtime or editor.
- Executable game logic exists solely as compiled TypeScript modules (PlayerController / SentryAI) that the app imports at build time. `ScriptSystem.attach` requires a `NexoraScript` object, not a string/source code.
- `ScriptContext` is a narrow object; scripts do not receive `window`, `document`, `fetch`, `localStorage` or engine internals. (As TypeScript modules, they could import such globals at authoring time — that is trusted developer code, not project data.)
- CSP: not set in the generated Android WebView / Vite index; adding a strict CSP meta tag is recommended future hardening for the web build (note: inline styles/scripts and blob workers from Three/Rapier need care).

## Defensive limits

- Archive: ≤512 entries, ≤160 MB total expanded size, unsafe entry names rejected, format marker check, missing referenced assets rejected, JSON parse errors surfaced.
- Asset import: ≤40 MB per file, non-empty, filename ≤200 chars, duplicate content reuses existing asset.
- Script errors: captured per hook, max 5 per script then disabled; errors list capped at 100.
- Photos/network: no network requests are made by app code; no analytics/telemetry.

## Residual risks
- Whole-file glTF payloads up to 40 MB may cause large memory/GPU allocations on low-memory devices (DoS-ish, user-initiated import; mitigated by file size limit only).
- localStorage project JSON has no quota-exceeded recovery UI besides save error toast; IndexedDB writes may fail in private mode (surfaced as errors).
- Archive imported into an existing project id regenerates project id, but asset ids are not re-scoped; an attacker-crafted archive could overwrite an unrelated stored asset with the same random id (low probability; does not grant code execution). Future: re-key imported asset ids.
- Decompression bombs are limited by the 160 MB expanded-size check on declared sizes before extraction.
- HTML injection: React escapes all strings; no `dangerouslySetInnerHTML` is used; archive names render as text.
