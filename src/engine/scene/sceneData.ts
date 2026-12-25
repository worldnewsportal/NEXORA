import * as THREE from 'three';
import { generateId, isValidIdFormat, type EntityType } from '../core/ids';

export type ComponentTypeName = 'transform' | 'mesh' | 'camera' | 'light' | 'model' | 'physics' | 'script';

/** PBR-style material values stored on mesh/model components (all optional with safe defaults). */
export interface MaterialData {
  color?: string;
  metalness?: number;
  roughness?: number;
  emissiveIntensity?: number;
  opacity?: number;
  wireframe?: boolean;
  doubleSided?: boolean;
}

export type PhysicsBodyType = 'static' | 'dynamic' | 'kinematic';
export type ColliderShape = 'box' | 'sphere' | 'capsule';

export interface PhysicsComponentData {
  bodyType: PhysicsBodyType;
  collider: ColliderShape;
  /** Half extents for box, radius for sphere/capsule, half-height for capsule. */
  size?: number;
  friction?: number;
  restitution?: number;
  sensor?: boolean;
}

export interface TransformData {
  position: [number, number, number];
  /** Quaternion [x, y, z, w]. */
  rotation: [number, number, number, number];
  scale: [number, number, number];
}

export interface SceneComponentData {
  id: string;
  type: ComponentTypeName;
  /** Format version for this component's payload shape. */
  version: 1;
  enabled: boolean;
  data: Record<string, unknown>;
}

export interface SceneEntityData {
  id: string;
  name: string;
  enabled: boolean;
  transform: TransformData;
  parent: string | null;
  children: string[];
  components: SceneComponentData[];
}

export interface SceneData {
  id: string;
  name: string;
  entities: Record<string, SceneEntityData>;
  rootOrder: string[];
}

export const TRANSFORM_DEFAULT: TransformData = {
  position: [0, 0, 0],
  rotation: [0, 0, 0, 1],
  scale: [1, 1, 1],
};

export function createComponent(type: ComponentTypeName, data: Record<string, unknown> = {}): SceneComponentData {
  return { id: generateId('entity'), type, version: 1, enabled: true, data };
}

export function createEntity(name: string, transform: TransformData = TRANSFORM_DEFAULT): SceneEntityData {
  return {
    id: generateId('entity'),
    name,
    enabled: true,
    transform: structuredClone(transform),
    parent: null,
    children: [],
    components: [],
  };
}

export function createSceneData(name: string): SceneData {
  return { id: generateId('scene'), name, entities: {}, rootOrder: [] };
}

export function applyTransform(entity: SceneEntityData, matrix: THREE.Matrix4): void {
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  matrix.decompose(position, quaternion, scale);
  entity.transform.position = [position.x, position.y, position.z];
  entity.transform.rotation = [quaternion.x, quaternion.y, quaternion.z, quaternion.w];
  entity.transform.scale = [scale.x, scale.y, scale.z];
}

export function entityMatrix(entity: SceneEntityData): THREE.Matrix4 {
  const [px, py, pz] = entity.transform.position;
  const [rx, ry, rz, rw] = entity.transform.rotation;
  const [sx, sy, sz] = entity.transform.scale;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(px, py, pz),
    new THREE.Quaternion(rx, ry, rz, rw),
    new THREE.Vector3(sx, sy, sz),
  );
}

export { generateId, isValidIdFormat };
export type { EntityType };
