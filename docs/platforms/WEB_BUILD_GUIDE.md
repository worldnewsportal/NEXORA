# Web Build Guide

## Commands

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build        # → dist/ (index.html, assets/*.js|css, favicon, manifest.webmanifest, sw.js, icon.svg)
npm run preview -- --host 127.0.0.1 --port 4173   # serves the production build locally
```

## Output (verified locally with Vite 7.3.7, Node v24.22.3)

- `dist/index.html` — viewport meta `viewport-fit=cover`, theme color, title, manifest link, inline SVG favicon, PWA register (skipped inside Capacitor native shell).
- `dist/assets/index-*.js` ≈ 1.05 MB minified (≈ 287 KB gzip) — React editor + Three.js + engine.
- `dist/assets/rapier.es-*.js` ≈ 2.06 MB (≈ 766 KB gzip) — **lazy dynamic import**, loaded on first Play / physics use.
- `dist/assets/index-*.css` ≈ 28.6 KB (≈ 6.2 KB gzip).
- Vite warns about chunk size > 500 KB — expected for Three.js; considered acceptable for now (could be split further via `manualChunks`).
- `dist/sw.js`, `dist/manifest.webmanifest`, `dist/icon.svg` copied from `public/`.

## Hosting

- Any static host with HTTPS (or localhost) — service workers and WebCrypto require a secure context.
- Single-page app; no server routes. Correct MIME for `.js`/`.wasm` (already inlined in the Rapier chunk) and `.webmanifest`.
- Production `sw.js`: precaches `/`, `/index.html`, `/manifest.webmanifest`, `/icon.svg`; navigation requests are network-first with cached fallback; hashed `/assets/*` are cache-first after first fetch. Cache name `nexora-shell-v1` — bump it when changing strategy.

## Renderer requirements

- WebGL 2 is required (editor and Play). WebGPU is detected but not used.
- Recommended: recent Chrome/Edge/Firefox/Safari; mobile Chrome/Android System WebView with WebGL 2.

## Offline

After first successful load on HTTPS, the editor shell + hashed JS (incl. Rapier chunk once Play was entered at least once while online) are cached; projects/assets are local (localStorage + IndexedDB). See `OFFLINE_AND_STORAGE.md`.

## Verification status

- `npm run build` executed successfully here; bundle sizes are from the actual build output.
- **NOT TESTED:** serving via `vite preview`, real-browser rendering, service-worker offline reload on a device. Use the manual checklist in `docs/editor/EDITOR_TEST_PLAN.md`.
