import { isValidIdFormat } from '../core/ids';
import type { SceneData } from '../scene/sceneData';
import type { QualityTier } from '../render/quality';

/** Current project format version. Bump when the format changes, add a migration. */
export const PROJECT_FORMAT_VERSION = 1;

export interface AssetMetadata {
  id: string;
  name: string;
  /** e.g. 'model/gltf-binary', 'image/png' */
  mimeType: string;
  sizeBytes: number;
  addedAt: number;
}

export interface InputBindingData {
  action: string;
  /** Logical input source: 'touch' | 'keyboard' | 'pointer' | 'gamepad'. */
  source: string;
  /** Source-specific code (key code, button index, gesture name). */
  code: string;
}

export interface PhysicsSettings {
  enabled: boolean;
  gravity: [number, number, number];
}

export interface ProjectSettings {
  [key: string]: unknown;
}

export interface ProjectManifest {
  /** Discriminator for validation. */
  kind: 'nexora.project';
  formatVersion: number;
  engineRange: { min: number; max: number };
  projectId: string;
  name: string;
  startupSceneId: string | null;
  sceneIds: string[];
  assetRegistry: AssetMetadata[];
  inputMap: InputBindingData[];
  quality: QualityTier;
  physics: PhysicsSettings;
  settings: ProjectSettings;
  /** Unknown keys from newer formats are preserved here, never discarded. */
  extra?: Record<string, unknown>;
}

export interface ProjectBundle {
  manifest: ProjectManifest;
  scenes: Record<string, SceneData>;
}

const QUALITY_TIERS = new Set(['low', 'balanced', 'high', 'experimental']);
const INPUT_SOURCES = new Set(['touch', 'keyboard', 'pointer', 'gamepad']);

function validateSceneList(manifest: ProjectManifest, errors: string[]): void {
  if (!Array.isArray(manifest.sceneIds)) {
    errors.push('sceneIds must be an array');
    return;
  }
  for (const id of manifest.sceneIds) {
    if (!isValidIdFormat(id, 'scene')) errors.push(`sceneIds contains invalid scene id "${id}"`);
  }
  if (new Set(manifest.sceneIds).size !== manifest.sceneIds.length) {
    errors.push('sceneIds contains duplicates');
  }
  if (manifest.startupSceneId !== null) {
    if (!isValidIdFormat(manifest.startupSceneId, 'scene')) {
      errors.push(`startupSceneId "${manifest.startupSceneId}" is invalid`);
    } else if (!manifest.sceneIds.includes(manifest.startupSceneId)) {
      errors.push(`startupSceneId "${manifest.startupSceneId}" is not in sceneIds`);
    }
  }
}

/** Validate a project manifest (structure only; scenes validated separately). */
export function validateManifest(input: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null) return { valid: false, errors: ['manifest must be an object'] };
  const manifest = input as ProjectManifest;

  if (manifest.kind !== 'nexora.project') errors.push('manifest.kind must be "nexora.project"');
  if (typeof manifest.formatVersion !== 'number' || !Number.isInteger(manifest.formatVersion) || manifest.formatVersion < 1) {
    errors.push('formatVersion must be a positive integer');
  }
  if (
    typeof manifest.engineRange !== 'object' ||
    manifest.engineRange === null ||
    typeof manifest.engineRange.min !== 'number' ||
    typeof manifest.engineRange.max !== 'number' ||
    manifest.engineRange.min > manifest.engineRange.max
  ) {
    errors.push('engineRange must be { min, max } with min <= max');
  }
  if (!isValidIdFormat(manifest.projectId, 'project')) errors.push('projectId is missing or invalid');
  if (typeof manifest.name !== 'string' || manifest.name.length === 0) errors.push('name must be a non-empty string');
  validateSceneList(manifest, errors);

  if (!Array.isArray(manifest.assetRegistry)) {
    errors.push('assetRegistry must be an array');
  } else {
    manifest.assetRegistry.forEach((asset, i) => {
      if (!isValidIdFormat(asset?.id, 'asset')) errors.push(`assetRegistry[${i}].id is invalid`);
      if (typeof asset?.name !== 'string' || asset.name.length === 0) errors.push(`assetRegistry[${i}].name must be non-empty`);
      if (typeof asset?.mimeType !== 'string' || asset.mimeType.length === 0) errors.push(`assetRegistry[${i}].mimeType must be non-empty`);
      if (typeof asset?.sizeBytes !== 'number' || asset.sizeBytes < 0) errors.push(`assetRegistry[${i}].sizeBytes must be >= 0`);
      if (typeof asset?.addedAt !== 'number') errors.push(`assetRegistry[${i}].addedAt must be a number`);
    });
  }

  if (!Array.isArray(manifest.inputMap)) {
    errors.push('inputMap must be an array');
  } else {
    manifest.inputMap.forEach((binding, i) => {
      if (typeof binding?.action !== 'string' || binding.action.length === 0) errors.push(`inputMap[${i}].action must be non-empty`);
      if (!INPUT_SOURCES.has(binding?.source)) errors.push(`inputMap[${i}].source must be one of touch|keyboard|pointer|gamepad`);
      if (typeof binding?.code !== 'string' || binding.code.length === 0) errors.push(`inputMap[${i}].code must be non-empty`);
    });
  }

  if (!QUALITY_TIERS.has(manifest.quality)) errors.push('quality must be one of low|balanced|high|experimental');
  if (
    typeof manifest.physics !== 'object' ||
    manifest.physics === null ||
    typeof manifest.physics.enabled !== 'boolean' ||
    !Array.isArray(manifest.physics.gravity) ||
    manifest.physics.gravity.length !== 3 ||
    !manifest.physics.gravity.every((g) => typeof g === 'number' && Number.isFinite(g))
  ) {
    errors.push('physics must be { enabled: boolean, gravity: [x,y,z] }');
  }
  if (typeof manifest.settings !== 'object' || manifest.settings === null) errors.push('settings must be an object');

  return { valid: errors.length === 0, errors };
}

/** Validate a full project bundle (manifest + scenes). */
export function validateProjectBundle(bundle: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (typeof bundle !== 'object' || bundle === null) return { valid: false, errors: ['bundle must be an object'] };
  const b = bundle as ProjectBundle;
  const manifestResult = validateManifest(b.manifest);
  errors.push(...manifestResult.errors.map((e) => `manifest: ${e}`));
  if (typeof b.scenes !== 'object' || b.scenes === null) {
    errors.push('scenes must be an object');
    return { valid: false, errors };
  }
  for (const [id, scene] of Object.entries(b.scenes)) {
    if (id !== scene.id) errors.push(`scenes key "${id}" does not match scene.id`);
  }
  if (manifestResult.valid && Array.isArray(b.manifest.sceneIds)) {
    for (const sceneId of b.manifest.sceneIds) {
      if (!b.scenes[sceneId]) errors.push(`manifest.sceneIds references missing scene "${sceneId}"`);
    }
    for (const sceneId of Object.keys(b.scenes)) {
      if (!b.manifest.sceneIds.includes(sceneId)) errors.push(`scenes contains unlisted scene "${sceneId}"`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export type { SceneData };
