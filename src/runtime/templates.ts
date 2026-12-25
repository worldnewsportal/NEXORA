import {
  generateId,
  PROJECT_FORMAT_VERSION,
  Scene,
  createSceneData,
  type ProjectBundle,
  type ProjectManifest,
  type QualityTier,
} from '@/engine';
import { addPhysicsComponent, addPrimitiveEntity } from '@/editor/sceneOps';

export type TemplateId = 'starter' | 'empty' | 'arena';

export const TEMPLATES: { id: TemplateId; nameKey: string }[] = [
  { id: 'starter', nameKey: 'templateStarter' },
  { id: 'arena', nameKey: 'templateArena' },
  { id: 'empty', nameKey: 'templateEmpty' },
];

export function createSceneForTemplate(template: TemplateId, name = 'World 01'): Scene {
  const scene = new Scene(createSceneData(name));
  if (template === 'empty') return scene;
  if (template === 'starter') {
    addPrimitiveEntity(scene, 'torus', 'Core Prism', '#22d3ee', [0, 0.35, 0], 1.35, 0.7);
    addPrimitiveEntity(scene, 'sphere', 'Neon Orb', '#a78bfa', [-2.2, 0.95, -0.8], 1.0, 0.5);
    addPrimitiveEntity(scene, 'octahedron', 'Pink Shard', '#f472b6', [2.1, 1.25, -0.6], 0.9, -0.8);
    addPrimitiveEntity(scene, 'box', 'Sky Cube', '#34d399', [-1.7, -0.55, 1.4], 0.7, -0.5);
    addPrimitiveEntity(scene, 'cone', 'Solar Cone', '#facc15', [1.7, -0.65, 1.2], 0.75, 0.9);
    return scene;
  }
  // arena: neon decorations + physics props used by Play mode.
  addPrimitiveEntity(scene, 'torus', 'Core Prism', '#22d3ee', [0, 1.1, 0], 1.1, 0.7);
  addPrimitiveEntity(scene, 'sphere', 'Neon Orb', '#a78bfa', [-5.6, 0.7, -5.4], 0.9, 0.5);
  addPrimitiveEntity(scene, 'octahedron', 'Pink Shard', '#f472b6', [5.6, 1.1, -5.4], 0.85, -0.8);
  addPrimitiveEntity(scene, 'cone', 'Solar Cone', '#facc15', [6.2, -0.6, 4.6], 0.8, 0.9);
  const crates: Array<{ name: string; color: string; pos: [number, number, number]; scale: number }> = [
    { name: 'Crate A', color: '#fb923c', pos: [-3.2, 0.1, -1.6], scale: 0.9 },
    { name: 'Crate B', color: '#34d399', pos: [2.4, 0.1, -3.4], scale: 0.9 },
    { name: 'Crate C', color: '#f472b6', pos: [3.6, 0.1, 1.4], scale: 0.75 },
  ];
  for (const c of crates) {
    const e = addPrimitiveEntity(scene, 'box', c.name, c.color, c.pos, c.scale, 0);
    addPhysicsComponent(e, { bodyType: 'dynamic', collider: 'box', size: 0.475, friction: 0.6, restitution: 0.15, sensor: false });
  }
  // Static neon pillars.
  const pillars: Array<{ name: string; color: string; pos: [number, number, number]; scale: number }> = [
    { name: 'Pillar West', color: '#22d3ee', pos: [-5.4, 0.2, 1.6], scale: 0.9 },
    { name: 'Pillar East', color: '#a78bfa', pos: [5.4, 0.2, -1.6], scale: 0.9 },
  ];
  for (const p of pillars) {
    const e = addPrimitiveEntity(scene, 'box', p.name, p.color, p.pos, p.scale, 0);
    addPhysicsComponent(e, { bodyType: 'static', collider: 'box', size: 0.45 });
  }
  return scene;
}

export function createManifest(projectId: string, name: string, scene: Scene, quality: QualityTier = 'balanced'): ProjectManifest {
  return {
    kind: 'nexora.project',
    formatVersion: PROJECT_FORMAT_VERSION,
    engineRange: { min: 1, max: PROJECT_FORMAT_VERSION },
    projectId,
    name,
    startupSceneId: scene.id,
    sceneIds: [scene.id],
    assetRegistry: [],
    inputMap: [],
    quality,
    physics: { enabled: true, gravity: [0, -19.6, 0] },
    settings: {},
  };
}

export function createBundle(projectId: string, name: string, scene: Scene, quality: QualityTier = 'balanced'): ProjectBundle {
  return { manifest: createManifest(projectId, name, scene, quality), scenes: { [scene.id]: scene.data } };
}

export function newProjectId(): string {
  return generateId('project');
}
