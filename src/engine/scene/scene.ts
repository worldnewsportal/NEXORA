import * as THREE from 'three';
import { validateScene } from './sceneValidate';
import type { SceneData, SceneEntityData } from './sceneData';
import { createSceneData, createEntity } from './sceneData';

export type { SceneData, SceneEntityData };

/**
 * Runtime scene model: wraps SceneData and maintains a parallel
 * Three.js object graph. Kept in sync through explicit mutation methods —
 * serialization always goes through the data, never the Three objects.
 */
export class Scene {
  readonly data: SceneData;
  readonly root: THREE.Group = new THREE.Group();

  constructor(data?: SceneData) {
    this.data = data ?? createSceneData('Untitled Scene');
  }

  get id(): string {
    return this.data.id;
  }

  get name(): string {
    return this.data.name;
  }

  addEntity(name: string, parent: string | null = null): SceneEntityData {
    const entity = createEntity(name);
    this.data.entities[entity.id] = entity;
    if (parent === null) {
      this.data.rootOrder.push(entity.id);
    } else {
      const parentNode = this.data.entities[parent];
      if (!parentNode) throw new Error(`Parent entity "${parent}" does not exist`);
      parentNode.children.push(entity.id);
      entity.parent = parent;
    }
    return entity;
  }

  removeEntity(id: string): void {
    const entity = this.data.entities[id];
    if (!entity) return;
    for (const childId of [...entity.children]) this.removeEntity(childId);
    if (entity.parent) {
      const parent = this.data.entities[entity.parent];
      if (parent) parent.children = parent.children.filter((c) => c !== id);
    } else {
      this.data.rootOrder = this.data.rootOrder.filter((e) => e !== id);
    }
    delete this.data.entities[id];
  }

  validate(): { valid: boolean; errors: string[] } {
    return validateScene(this.data);
  }
}
