import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AnimationClip } from 'three';

export interface ModelStats {
  meshes: number;
  triangles: number;
  materials: number;
  textures: number;
  animations: number;
  skeletons: number;
  nodes: number;
  warnings: string[];
}

export interface ImportedModel {
  object: THREE.Object3D;
  animations: AnimationClip[];
  stats: ModelStats;
}

export interface ModelValidation {
  ok: boolean;
  format: 'glb' | 'gltf' | 'unknown';
  error?: string;
}

/** Cheap structural validation before handing bytes to GLTFLoader. */
export function validateModelBytes(name: string, data: ArrayBuffer): ModelValidation {
  const lower = name.toLowerCase();
  const bytes = new Uint8Array(data);
  if (bytes.length < 12) return { ok: false, format: 'unknown', error: 'File is too small to be a glTF/GLB asset' };
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic === 'glTF') {
    const view = new DataView(data);
    const version = view.getUint32(4, true);
    if (version !== 2) return { ok: false, format: 'glb', error: `Unsupported GLB container version ${version} (only glTF 2.0 supported)` };
    return { ok: true, format: 'glb' };
  }
  if (lower.endsWith('.gltf') || bytes[0] === 0x7b) {
    return { ok: true, format: 'gltf' };
  }
  return { ok: false, format: 'unknown', error: 'Unsupported model format — convert to glTF 2.0 (.gltf) or binary glTF (.glb)' };
}

/** Parse a GLB/GLB-embedded glTF via Three.js GLTFLoader without executing external resources. */
export async function parseModel(name: string, data: ArrayBuffer): Promise<ImportedModel> {
  const validation = validateModelBytes(name, data);
  if (!validation.ok) throw new Error(validation.error ?? 'Invalid model file');
  const loader = new GLTFLoader();
  const warnings: string[] = [];
  let gltf: Awaited<ReturnType<GLTFLoader['parseAsync']>>;
  try {
    // GLTFLoader accepts an ArrayBuffer for both GLB and JSON-encoded glTF.
    gltf = await loader.parseAsync(data, '');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse model "${name}": ${message}`);
  }
  const stats: ModelStats = {
    meshes: 0,
    triangles: 0,
    materials: 0,
    textures: 0,
    animations: gltf.animations?.length ?? 0,
    skeletons: 0,
    nodes: 0,
    warnings,
  };
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  gltf.scene.traverse((obj) => {
    stats.nodes++;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      stats.meshes++;
      const geo = mesh.geometry;
      const index = geo?.index;
      const pos = geo?.attributes?.position;
      if (index) stats.triangles += Math.floor(index.count / 3);
      else if (pos) stats.triangles += Math.floor(pos.count / 3);
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const m of list) {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.normalMap) textures.add(std.normalMap);
        if (std.roughnessMap) textures.add(std.roughnessMap);
        if (std.metalnessMap) textures.add(std.metalnessMap);
        if (std.emissiveMap) textures.add(std.emissiveMap);
      }
    }
    if ((obj as THREE.Bone).isBone || (obj as THREE.SkinnedMesh).isSkinnedMesh) stats.skeletons++;
  });
  stats.materials = materials.size;
  stats.textures = textures.size;
  if (stats.triangles > 300_000) warnings.push(`High triangle count (${stats.triangles.toLocaleString()}) — consider optimizing for mobile`);
  if (stats.textures > 0) warnings.push('Textures are decoded at runtime; check memory on low-end phones');
  if (stats.skeletons > 0) warnings.push('Skeletal animation detected; skinning cost scales with bone count');
  return { object: gltf.scene, animations: gltf.animations ?? [], stats };
}

/** Deep disposal of a loaded model graph. */
export function disposeModel(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      materials.add(m);
      const std = m as THREE.MeshStandardMaterial;
      for (const t of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.emissiveMap]) if (t) textures.add(t);
    }
  });
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}

/** Merge an imported scene into a Three root with optional material overrides for previews. */
export function fitModelToSize(object: THREE.Object3D, targetSize = 1.4): void {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDim) || maxDim <= 0) return;
  const scale = targetSize / maxDim;
  object.scale.multiplyScalar(scale);
}
