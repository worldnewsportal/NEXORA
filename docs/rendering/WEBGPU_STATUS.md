# WebGPU Status

**Detected only — not implemented as a render backend.**

- `detectCapabilities()` (`src/engine/render/rendererAdapter.ts`) probes `navigator.gpu.requestAdapter()` and reports `capabilities.webgpu: boolean`.
- `createRendererAdapter('auto')` always selects WebGL 2 when available and logs an informative message if WebGPU is detected.
- Requesting `renderer: 'webgpu'` (or the adapter factory's equivalent) does not currently produce a WebGPU renderer; the app remains on WebGL 2. WebGPU is future/optional work.
- `tierForDevice` gives a `high` suggestion when WebGPU + ≥8 GB (or unknown) memory; this is a heuristic, not evidence of WebGPU rendering.
- Why: Three.js `WebGPURenderer` is still evolving and the cross-platform requirement makes WebGL 2 the safe baseline for Android WebView. Any future WebGPU backend must keep the WebGL 2 path as fallback and be validated on device.

Status label: **detected / NOT IMPLEMENTED / NOT TESTED**.
