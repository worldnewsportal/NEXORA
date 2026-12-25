# Materials Reference (Phase 5)

| Field | Range (Inspector) | Default | Three mapping |
|---|---|---|---|
| color | palette or color picker | per shape preset | `MeshStandardMaterial.color` |
| metalness | 0–1 | 0.55 | `material.metalness` |
| roughness | 0.05–1 | 0.25 | `material.roughness` |
| emissiveIntensity | 0–2 | 0.5 | `material.emissive = color`, `emissiveIntensity` |
| opacity | 0.1–1 | 1 | `transparent = opacity < 1`, `opacity` |
| wireframe | bool | false | `material.wireframe` |
| doubleSided | bool | false | `side = FrontSide | DoubleSide` |
| spin | -3..3 rad/s | 0.6 (add) | visual Y rotation speed in viewport and Play (models: base-rotation Y + slight X sway in Play) |

- Palette: cyan `#22d3ee`, violet `#a78bfa`, pink `#f472b6`, yellow `#facc15`, green `#34d399`, orange `#fb923c`, slate `#e2e8f0`; custom color picker supported.
- Extract from `MaterialData` in `src/engine/scene/sceneData.ts` (data model) — stored as free-form component `data` keys.
- Not implemented: texture slots (albedo/normal/roughness maps) on primitive materials, emission maps, alpha modes beyond basic blend, PBR metalness/roughness workflow for glTF-only, material presets library, environment reflections/IBL, shader graph. These are Phase 5 stretch goals left explicitly out of scope.
