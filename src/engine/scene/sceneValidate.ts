import { isValidIdFormat } from '../core/ids';
import type { SceneComponentData, SceneData, SceneEntityData } from './sceneData';

export interface SceneValidationResult {
  valid: boolean;
  errors: string[];
}

const COMPONENT_TYPES = new Set(['transform', 'mesh', 'camera', 'light', 'model', 'physics', 'script']);

function isFiniteTuple(v: unknown, n: number): v is number[] {
  return Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number' && Number.isFinite(x));
}

function validateComponent(component: SceneComponentData, errors: string[], where: string): void {
  if (!isValidIdFormat(component.id)) errors.push(`${where}: invalid component id "${component.id}"`);
  if (!COMPONENT_TYPES.has(component.type)) errors.push(`${where}: unknown component type "${component.type}"`);
  if (component.version !== 1) errors.push(`${where}: unsupported component version ${component.version}`);
  if (typeof component.enabled !== 'boolean') errors.push(`${where}: "enabled" must be a boolean`);
  if (typeof component.data !== 'object' || component.data === null) {
    errors.push(`${where}: component data must be an object`);
  }
}

function validateEntity(entity: SceneEntityData, errors: string[], where: string): void {
  if (!isValidIdFormat(entity.id)) errors.push(`${where}: invalid entity id "${entity.id}"`);
  if (typeof entity.name !== 'string' || entity.name.length === 0) errors.push(`${where}: name must be a non-empty string`);
  if (typeof entity.enabled !== 'boolean') errors.push(`${where}: "enabled" must be a boolean`);
  if (!isFiniteTuple(entity.transform.position, 3)) errors.push(`${where}: transform.position must be 3 finite numbers`);
  if (!Array.isArray(entity.transform.rotation) || entity.transform.rotation.length !== 4) {
    errors.push(`${where}: transform.rotation must be a 4-number quaternion`);
  } else if (!entity.transform.rotation.every((x) => typeof x === 'number' && Number.isFinite(x))) {
    errors.push(`${where}: transform.rotation must contain only finite numbers`);
  }
  if (!isFiniteTuple(entity.transform.scale, 3)) errors.push(`${where}: transform.scale must be 3 finite numbers`);
  if (entity.parent !== null && !isValidIdFormat(entity.parent)) errors.push(`${where}: parent must be null or a valid entity id`);
  if (!Array.isArray(entity.children) || entity.children.some((c) => !isValidIdFormat(c))) {
    errors.push(`${where}: children must be an array of valid entity ids`);
  }
  if (!Array.isArray(entity.components)) {
    errors.push(`${where}: components must be an array`);
    return;
  }
  entity.components.forEach((component, i) => validateComponent(component, errors, `${where}.components[${i}]`));
}

/** Detect cyclic parent/child relationships. Returns list of ids in cycles. */
export function findCyclicEntities(scene: SceneData): string[] {
  const cyclic: string[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string, path: string[]): void => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'visiting') {
      cyclic.push(...path.slice(path.indexOf(id)));
      return;
    }
    state.set(id, 'visiting');
    const entity = scene.entities[id];
    if (entity?.parent) visit(entity.parent, [...path, id]);
    state.set(id, 'done');
  };
  for (const id of Object.keys(scene.entities)) visit(id, []);
  return [...new Set(cyclic)];
}

/** Validate scene structure: schemas, references, cycles, root order. */
export function validateScene(scene: unknown): SceneValidationResult {
  const errors: string[] = [];
  if (typeof scene !== 'object' || scene === null) {
    return { valid: false, errors: ['scene must be an object'] };
  }
  const s = scene as SceneData;
  if (!isValidIdFormat(s.id, 'scene')) errors.push('scene.id is missing or invalid');
  if (typeof s.name !== 'string' || s.name.length === 0) errors.push('scene.name must be a non-empty string');
  if (typeof s.entities !== 'object' || s.entities === null) {
    return { valid: false, errors: [...errors, 'scene.entities must be an object'] };
  }
  for (const [id, entity] of Object.entries(s.entities)) {
    if (id !== entity.id) errors.push(`scene.entities key "${id}" does not match entity.id "${entity.id}"`);
    validateEntity(entity, errors, `entities.${id}`);
  }
  // dangling references
  for (const [id, entity] of Object.entries(s.entities)) {
    if (entity.parent && !s.entities[entity.parent]) {
      errors.push(`entities.${id}.parent references missing entity "${entity.parent}"`);
    }
    for (const child of entity.children) {
      if (!s.entities[child]) errors.push(`entities.${id}.children references missing entity "${child}"`);
    }
  }
  // cyclic hierarchy
  const cyclic = findCyclicEntities(s);
  if (cyclic.length > 0) errors.push(`cyclic hierarchy involving: ${cyclic.join(', ')}`);
  // root order consistency
  if (!Array.isArray(s.rootOrder)) errors.push('scene.rootOrder must be an array');
  const roots = Object.values(s.entities).filter((e) => e.parent === null).map((e) => e.id);
  if (Array.isArray(s.rootOrder)) {
    const rootSet = new Set(roots);
    for (const id of s.rootOrder) {
      if (!rootSet.has(id)) errors.push(`rootOrder contains non-root id "${id}"`);
    }
    if (s.rootOrder.length !== roots.length) errors.push('rootOrder does not include all root entities');
  }
  // children/parent symmetry
  for (const [id, entity] of Object.entries(s.entities)) {
    for (const child of entity.children) {
      if (s.entities[child] && s.entities[child].parent !== id) {
        errors.push(`entities.${id}.children contains "${child}" whose parent is "${s.entities[child].parent}"`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}
