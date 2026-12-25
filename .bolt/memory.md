# Project memory

## Product intent & audience

- **NEXORA**: a game engine + editor built around Three.js (not a fork of Three.js), with editor UI in React/TypeScript and game logic in TypeScript via an SDK. No custom scripting language.
- Multi-phase build; current phase (Phase 1) is documentation-only — vision, research, requirements, budgets, roadmap, risk register. No engine code yet.
- Target users include phone-only developers; touch-first, offline-first editing with no mandatory account/cloud. Supabase client exists in the starter but is optional; core editing works without it.
- Export targets: Web, Android (APK via Capacitor or similar — native shell hosting web tech, not a native renderer), iOS (builds require Apple toolchain; never promised from phone). Android on-device export investigated within toolchain limits with a documented remote-build fallback.
- Explicit exclusions for first release: no AAA-visual claims, no desktop/console export, no running untrusted project code, no physics tuning/advanced lighting/asset store (later phases).

## Brand personality & voice

- Honest and precise: unverified claims labeled as untested; budgets framed as hypotheses, not results.
- Planning/docs use cited sources with link + date checked.

## Visual design & UX direction

- Stack: React + TypeScript + Vite + Tailwind, lucide-react icons, `@/` path alias. Existing starter shell is kept and extended — editor UI foundation.
- Touch-first editor: portrait and landscape layouts, one-handed reachable controls, virtual keyboard handling, interruption/recovery.
- Planned quality tiers: Low, Balanced, High, Experimental; benchmark via a controlled demo scene.
- Performance targets (hypotheses): 30 FPS on low/mid-range Android, 60 FPS on stronger devices; budgets for frame time, draw calls, triangles, texture/script memory, startup time, app size.

## Decisions, constraints & rationale

- Tech baseline research: Three.js WebGL vs WebGPU renderer, TSL maturity, Rapier 3D (WASM) vs alternatives for mobile, glTF/GLB + mobile texture compression.
- No git repository in this environment; Bolt Version History handles rollbacks instead of feature branches.
- No physical Android test device connected; all device performance claims remain unverified until tested.
- TypeScript everywhere; React only for editor UI.
- Deliverables per phase end with a phase report and exact task list for the next prompt to preserve context.

## Open questions & assumptions

- User approved proceeding ("go"); pending confirmations: whether Phase 1 includes a small visible landing page alongside docs, and which specific Android model is the low/mid-range benchmark target.
- Unresolved: exact feasibility of on-device Android export once toolchain limits are known; browser/webview support matrices to be documented after research.
- Assumption: Supabase may be used later for optional sync/auth, but is not required for core editing.