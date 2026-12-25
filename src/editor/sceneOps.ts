import { generateId, Scene, type SceneEntityData, type SceneComponentData } from '@/engine';

export type ShapeName = 'box' | 'sphere' | 'torus' | 'octahedron' | 'cone';

export interface ShapePreset {
  shape: ShapeName;
  label: string;
}

export const SHAPE_PRESETS: ShapePreset[] = [
  { shape: 'box', label: 'Box' },
  { shape: 'sphere', label: 'Sphere' },
  { shape: 'torus', label: 'Torus' },
  { shape: 'octahedron', label: 'Octa' },
  { shape: 'cone', label: 'Cone' },
];

export const PALETTE = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399', '#fb923c', '#e2e8f0'];

export function defaultColorFor(shape: ShapeName): string {
  const map: Record<ShapeName, string> = {
    box: '#34d399',
    sphere: '#a78bfa',
    torus: '#22d3ee',
    octahedron: '#f472b6',
    cone: '#facc15',
  };
  return map[shape];
}

export function addPrimitiveEntity(
  scene: Scene,
  shape: ShapeName,
  name?: string,
  color?: string,
  position: [number, number, number] = [0, 0.1, 0],
  scale = 1,
  spin = 0.6,
): SceneEntityData {
  const entity = scene.addEntity(name ?? capitalize(shape));
  entity.transform.position = [...position];
  entity.transform.scale = [scale, scale, scale];
  entity.components.push({
    id: generateId('entity'),
    type: 'mesh',
    version: 1,
    enabled: true,
    data: {
      shape,
      color: color ?? defaultColorFor(shape),
      spin,
      metalness: 0.55,
      roughness: 0.25,
      emissiveIntensity: 0.5,
      opacity: 1,
      wireframe: false,
      doubleSided: false,
    },
  });
  return entity;
}

export function addModelEntity(scene: Scene, assetId: string, name: string): SceneEntityData {
  const entity = scene.addEntity(name);
  entity.transform.position = [0, 0.4, 0];
  entity.components.push({
    id: generateId('entity'),
    type: 'model',
    version: 1,
    enabled: true,
    data: { modelAssetId: assetId, spin: 0 },
  });
  return entity;
}

export function addPhysicsComponent(entity: SceneEntityData, opts: Partial<{ bodyType: 'static' | 'dynamic' | 'kinematic'; collider: 'box' | 'sphere' | 'capsule'; size: number; friction: number; restitution: number; sensor: boolean }> = {}): SceneComponentData {
  const existing = entity.components.find((c) => c.type === 'physics');
  if (existing) {
    Object.assign(existing.data, opts);
    return existing;
  }
  const comp: SceneComponentData = {
    id: generateId('entity'),
    type: 'physics',
    version: 1,
    enabled: true,
    data: {
      bodyType: opts.bodyType ?? 'dynamic',
      collider: opts.collider ?? 'box',
      size: opts.size ?? 0.55,
      friction: opts.friction ?? 0.7,
      restitution: opts.restitution ?? 0.1,
      sensor: opts.sensor ?? false,
    },
  };
  entity.components.push(comp);
  return comp;
}

export function removeComponent(entity: SceneEntityData, type: string): void {
  entity.components = entity.components.filter((c) => c.type !== type);
}

export function renameEntity(scene: Scene, id: string, name: string): boolean {
  const entity = scene.data.entities[id];
  const trimmed = name.trim();
  if (!entity || !trimmed) return false;
  entity.name = trimmed.slice(0, 64);
  return true;
}

/** True if `candidateParent` is `id` itself or one of its descendants. */
export function wouldCreateCycle(scene: Scene, id: string, candidateParent: string | null): boolean {
  if (!candidateParent) return false;
  if (candidateParent === id) return true;
  let cur: string | null = candidateParent;
  const guard = new Set<string>();
  while (cur && !guard.has(cur)) {
    if (cur === id) return true;
    guard.add(cur);
    cur = scene.data.entities[cur]?.parent ?? null;
  }
  return false;
}

/** Change an entity's parent while keeping rootOrder/children consistent. Rejects cycles. */
export function reparentEntity(scene: Scene, id: string, newParent: string | null): { ok: boolean; error?: string } {
  const entity = scene.data.entities[id];
  if (!entity) return { ok: false, error: 'Entity not found' };
  if (newParent !== null && !scene.data.entities[newParent]) return { ok: false, error: 'Parent not found' };
  if (wouldCreateCycle(scene, id, newParent)) return { ok: false, error: 'Cannot parent an entity to itself or its descendant' };
  if (entity.parent === newParent) return { ok: true };
  if (entity.parent) {
    const oldParent = scene.data.entities[entity.parent];
    if (oldParent) oldParent.children = oldParent.children.filter((c) => c !== id);
  } else {
    scene.data.rootOrder = scene.data.rootOrder.filter((c) => c !== id);
  }
  entity.parent = newParent;
  if (newParent) {
    scene.data.entities[newParent].children.push(id);
  } else {
    scene.data.rootOrder.push(id);
  }
  return { ok: true };
}

/** Duplicate a single entity (children are not copied); the copy gets fresh stable IDs. */
export function duplicateEntity(scene: Scene, id: string): SceneEntityData | null {
  const src = scene.data.entities[id];
  if (!src) return null;
  const clone = structuredClone(src);
  clone.id = generateId('entity');
  clone.name = `${src.name} Copy`;
  clone.parent = null;
  clone.children = [];
  clone.components = clone.components.map((c) => ({ ...structuredClone(c), id: generateId('entity') }));
  scene.data.entities[clone.id] = clone;
  scene.data.rootOrder.push(clone.id);
  return clone;
}

export function deleteEntity(scene: Scene, id: string): boolean {
  if (!scene.data.entities[id]) return false;
  scene.removeEntity(id);
  return true;
}

/** Depth-first tree entry for hierarchy rendering. */
export interface TreeEntry {
  entity: SceneEntityData;
  depth: number;
}

export function flattenHierarchy(scene: Scene, filter = ''): TreeEntry[] {
  const out: TreeEntry[] = [];
  const needle = filter.trim().toLowerCase();
  const visits = (ids: string[], depth: number, ancestorsMatched: boolean): void => {
    for (const id of ids) {
      const entity = scene.data.entities[id];
      if (!entity) continue;
      const selfMatch = !needle || entity.name.toLowerCase().includes(needle);
      const matches = selfMatch || ancestorsMatched;
      if (matches) out.push({ entity, depth });
      visits(entity.children, depth + 1, matches && depth < 32);
    }
  };
  visits(scene.data.rootOrder, 0, false);
  return out;
}

export function snapshotScene(scene: Scene): string {
  return JSON.stringify(scene.data);
}

export function restoreScene(snapshot: string): Scene {
  return new Scene(JSON.parse(snapshot));
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Add an empty transform-only entity (useful as a parent / folder node). */
export function addEmptyEntity(scene: Scene, name = 'Empty'): SceneEntityData {
  return scene.addEntity(name);
}
