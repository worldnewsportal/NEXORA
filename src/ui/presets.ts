import { generateId, type Scene } from '@/engine';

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

export const PALETTE = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399', '#fb923c'];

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

export function addMeshEntity(
  scene: Scene,
  name: string,
  shape: ShapeName,
  color: string,
  position: [number, number, number] = [0, 0, 0],
  scale = 1,
  spin = 0.7,
) {
  const entity = scene.addEntity(name);
  entity.transform.position = [...position];
  entity.transform.scale = [scale, scale, scale];
  entity.components.push({
    id: generateId('entity'),
    type: 'mesh',
    version: 1,
    enabled: true,
    data: { shape, color, spin },
  });
  return entity;
}

/** Populate a scene with the neon starter set shown in the live viewport. */
export function populateStarterScene(scene: Scene): void {
  addMeshEntity(scene, 'Core Prism', 'torus', '#22d3ee', [0, 0.35, 0], 1.35, 0.7);
  addMeshEntity(scene, 'Neon Orb', 'sphere', '#a78bfa', [-2.2, 0.95, -0.8], 1.0, 0.5);
  addMeshEntity(scene, 'Pink Shard', 'octahedron', '#f472b6', [2.1, 1.25, -0.6], 0.9, -0.8);
  addMeshEntity(scene, 'Sky Cube', 'box', '#34d399', [-1.7, -0.55, 1.4], 0.7, -0.5);
  addMeshEntity(scene, 'Solar Cone', 'cone', '#facc15', [1.7, -0.65, 1.2], 0.75, 0.9);
}
