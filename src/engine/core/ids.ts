/**
 * Stable ID helpers for entities, components, scenes, assets.
 *
 * Persisted IDs must be stable across save/load. New documents get
 * generated IDs; validation never regenerates or mutates them.
 */
export type EntityType = 'entity' | 'scene' | 'asset' | 'project';

let counter = 0;

export function generateId(type: EntityType, random = Math.random): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.floor(random() * 0xffffffff).toString(36);
  return `${type}-${Date.now().toString(36)}-${counter.toString(36).padStart(4, '0')}-${rand}`;
}

export function isValidIdFormat(id: unknown, type?: EntityType): boolean {
  if (typeof id !== 'string' || id.length === 0 || id.length > 128) return false;
  const prefix = type ? `${type}-` : null;
  if (prefix) return id.startsWith(prefix);
  return /^(entity|scene|asset|project)-/.test(id);
}
