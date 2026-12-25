# Assets & Materials (Phase 5)

Status: implemented in `src/engine/assets/*`, `src/editor/AssetsPanel.tsx`, `src/editor/modelProvider.ts`. Asset store, import limits, hashing, dedupe, glTF validation/parse stats and archive integration are **unit-tested** (`content.test.ts`); UI flows are **NOT manually tested**.

## Asset model

```ts
type AssetKind = 'model' | 'image' | 'audio' | 'other';
interface AssetMeta { id; name; kind; mimeType; sizeBytes; hash; addedAt }
interface StoredAsset extends AssetMeta { data: ArrayBuffer }
interface AssetStorage { put; get; delete; list }
```

- `MemoryAssetStore` (tests/fallback) and `IndexedDbAssetStore` (browser/WebView, database `nexora-assets`, store `assets`) — no 5 MB localStorage limit for blobs.
- Manifest `assetRegistry` stores metadata only (`id,name,mimeType,sizeBytes,addedAt`); blobs live in IndexedDB and inside `.nexora` archives (`assets/<id>`).
- `kindForFile(name, mimeType)`: `.glb/.gltf` → model, `image/*` → image, `audio/*` → audio, else other.
- Import (`importAssetFile`): validates name (1–200 chars), rejects empty files and files > `MAX_ASSET_BYTES` (40 MB), computes **SHA-256** via WebCrypto (FNV-1a fallback), detects duplicates against existing metadata by hash and returns the existing asset, otherwise stores with generated `asset-…` id.

## glTF pipeline (`gltfImport.ts`)

- `validateModelBytes`: structural check before parsing — GLB magic `glTF` + container version 2; `.gltf`/`{` JSON accepted; anything else rejected with an explicit error. External `.gltf` buffers/images are **not fetched**; use self-contained `.glb` or embedded data-URI `.gltf`.
- `parseModel(name, data)`: Three.js `GLTFLoader.parseAsync(data, '')`; produces `{object, animations, stats}` where stats = meshes, triangles, materials, textures (map/normal/roughness/metalness), animations, skeletons, nodes, warnings. Errors are wrapped as `Failed to parse model "…"`.
- `disposeModel(root)`: disposes geometries, materials and texture maps (idempotent).
- `fitModelToSize(object, targetSize=1.4)`: normalizes the longest bounding-box side, centers X/Z and rests the base at y=0 (used by the editor preview and Play mode loading hooks where applied).
- Tests parse a minimal embedded-data-URI triangle: 1 mesh, 1 triangle, ≥1 material. `BufferGeometry` textures are not decoded in tests.
- Known limits: no Draco/Meshopt/KTX2 decoders registered, no texture memory cap enforcement, no GLB validation beyond header (full parse catches corruption), 40 MB per-file limit is not a recommended performance budget.

## Assets panel

Import multiple files at once (`accept=".glb,.gltf,image/*,audio/*"`), filter chips (All/Models/Images/Audio), image thumbnails via object URLs from IndexedDB, kind badge + human size + MIME, "in use" state when any entity references the asset (`modelAssetId`), "Add to scene" for models (creates a `model` component entity), delete disabled while in use, duplicate-import message, glTF stats message after model import. Metadata is persisted to the manifest on next save (save called after import).

## Materials

Mesh component `data` holds: `shape`, `color`, `metalness`, `roughness`, `emissiveIntensity`, `opacity`, `wireframe`, `doubleSided`, `spin`. Both the editor viewport and Play runtime build `THREE.MeshStandardMaterial` from these (emissive tied to color × emissiveIntensity; transparency when opacity < 1; `DoubleSide` when enabled; wireframe toggle). Model components reuse the glTF's own PBR materials.

See `MATERIALS.md` for the parameter table and limitations (no texture slots in the editor's custom material editor, no normal/roughness maps on primitives, no shader graph).
