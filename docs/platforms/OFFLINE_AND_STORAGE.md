# Offline-First Storage

Status: storage/offline logic implemented; offline behavior in a real browser/WebView **NOT TESTED** here.

## Local data map

| Data | Store | Key / DB | Notes |
|---|---|---|---|
| Project index | localStorage | `nexora:projects` | Array of `{id,name,createdAt,updatedAt,template}` |
| Project bundle | localStorage | `nexora:project:<id>` | `{manifest, scenes}` — JSON (no asset bytes) |
| Assets (models/images/audio) | IndexedDB | db `nexora-assets`, store `assets` | `StoredAsset` incl. `ArrayBuffer`; SHA-256 hash + kind metadata |
| Editor settings | localStorage | `nexora:editor:settings:v1` | language, tier, leftHanded, profiler, onboarding |
| Web shell | Cache Storage | `nexora-shell-v1` (service worker) | production web builds only |
| Autosave | debounce 2.5 s + `pagehide` | writes project bundle | Dirty indicator + `beforeunload` warning |

No accounts, no cloud, no network requests in app code, no telemetry.

## Offline behavior

- **Editor APK:** all code/assets bundled locally; editing/saving/play work offline after install (except features requiring network, of which there are none).
- **Web production build:** after first load, PWA service worker caches shell + hashed assets; subsequent loads navigate network-first with cache fallback; hashed assets cache-first. The Rapier chunk is only cached once Play has been opened online (or after first Play load; it is in `assets/` so the runtime fetch caches it on demand).
- **Dev server:** no service worker (`import.meta.env.PROD` guard).

## Storage risks

- `localStorage` quota (~5 MB) exceeded → project save fails; current save catches and shows an error toast ("Save failed") but has no quota-management UI. Typical scene JSON is a few KB–tens of KB.
- Clearing app/site data wipes projects and IndexedDB assets. **Recommendation:** export `.nexora` archives regularly (`Console → export` or `Projects → export`). Archive bundles include project JSON + asset blobs.
- IndexedDB may be unavailable in private browsing; import/asset list will show errors. `MemoryAssetStore` is the fallback in tests only.
- **Asset id collision on archive import:** IDs from an imported archive are kept; importing into fresh projects is safe. Malicious collisions could overwrite an existing same-id asset (no code execution). Future: re-key imported asset ids.
- WebView storage is not encrypted at rest. Do not store secrets in projects.

## Backup / recovery

- Export/import `.nexora` (zip: `archive.json`, `project.json`, `assets/<id>`), validated on import (entry limits, traversal, schema, referenced assets).
- On launch, most recently updated project opens; if none exist a seeded `Neon Arena` project is created.
- No versioned autosave history (single save); undo history is in-memory only.
