import { describe, it, expect } from 'vitest';
import {
  validateManifest,
  validateProjectBundle,
  PROJECT_FORMAT_VERSION,
  type ProjectManifest,
} from '@/engine/project/projectFormat';
import { checkCompatibility, migrateDocument } from '@/engine/project/projectMigrate';
import { validateScene } from '@/engine/scene/sceneValidate';
import { createSceneData, createEntity } from '@/engine/scene/sceneData';

function makeManifest(overrides: Partial<ProjectManifest> = {}): ProjectManifest {
  return {
    kind: 'nexora.project',
    formatVersion: PROJECT_FORMAT_VERSION,
    engineRange: { min: 1, max: PROJECT_FORMAT_VERSION },
    projectId: 'project-test-0000-abcd',
    name: 'Test Project',
    startupSceneId: null,
    sceneIds: [],
    assetRegistry: [],
    inputMap: [],
    quality: 'balanced',
    physics: { enabled: false, gravity: [0, -9.81, 0] },
    settings: {},
    ...overrides,
  };
}

describe('Project manifest validation', () => {
  it('accepts a well-formed manifest', () => {
    expect(validateManifest(makeManifest()).valid).toBe(true);
  });

  it('rejects bad kind, version, ids, and scene refs', () => {
    const result = validateManifest(
      makeManifest({
        kind: 'other' as never,
        formatVersion: 0,
        projectId: 'nope',
        startupSceneId: 'scene-missing-0000-abcd',
        sceneIds: [],
      }),
    );
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('kind'))).toBe(true);
    expect(result.errors.some((e) => e.includes('formatVersion'))).toBe(true);
    expect(result.errors.some((e) => e.includes('projectId'))).toBe(true);
    expect(result.errors.some((e) => e.includes('not in sceneIds'))).toBe(true);
  });

  it('rejects invalid physics settings', () => {
    const result = validateManifest(makeManifest({ physics: { enabled: true, gravity: [0, NaN, 0] } }));
    expect(result.valid).toBe(false);
  });

  it('validates a bundle including scene cross-references', () => {
    const scene = createSceneData('Main');
    const manifest = makeManifest({ sceneIds: [scene.id], startupSceneId: scene.id });
    const ok = validateProjectBundle({ manifest, scenes: { [scene.id]: scene } });
    expect(ok.valid).toBe(true);
    const missing = validateProjectBundle({ manifest, scenes: {} });
    expect(missing.valid).toBe(false);
    expect(missing.errors.some((e) => e.includes('missing scene'))).toBe(true);
  });
});

describe('Project format migrations', () => {
  it('loads a current-version document with no migrations applied', () => {
    const result = checkCompatibility({ formatVersion: 1 }, 1, { min: 1, max: 1 });
    expect(result.canLoad).toBe(true);
    expect(result.migratedDoc).toBeDefined();
  });

  it('refuses newer-than-engine formats', () => {
    const result = checkCompatibility({ formatVersion: 99 }, 1, { min: 1, max: 1 });
    expect(result.canLoad).toBe(false);
    expect(result.reason).toMatch(/newer than this engine/);
  });

  it('preserves unknown fields through migration (never silently discards)', () => {
    const doc = { formatVersion: 1, futureField: { a: 1 } };
    const { migrated } = migrateDocument(doc);
    expect(migrated.futureField).toEqual({ a: 1 });
  });
});

describe('Scene validation and serialization', () => {
  it('accepts a valid scene with hierarchy', () => {
    const scene = createSceneData('Test');
    const root = createEntity('Root');
    scene.entities[root.id] = root;
    scene.rootOrder = [root.id];
    const child = createEntity('Child');
    scene.entities[child.id] = child;
    child.parent = root.id;
    root.children.push(child.id);
    const result = validateScene(scene);
    expect(result.valid).toBe(true);
  });

  it('detects dangling parent references', () => {
    const scene = createSceneData('Test');
    const e = createEntity('Orphan');
    e.parent = 'entity-nonexistent-0000-abcd';
    scene.entities[e.id] = e;
    scene.rootOrder = [];
    expect(validateScene(scene).valid).toBe(false);
  });

  it('detects cyclic hierarchies', () => {
    const scene = createSceneData('Test');
    const a = createEntity('A');
    const b = createEntity('B');
    a.id = 'entity-a-0000-abcd';
    b.id = 'entity-b-0000-abcd';
    a.children.push(b.id);
    b.parent = a.id;
    b.children.push(a.id);
    a.parent = b.id;
    scene.entities[a.id] = a;
    scene.entities[b.id] = b;
    const result = validateScene(scene);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('cyclic'))).toBe(true);
  });

  it('serializes deterministically given the same ids', () => {
    const make = () => {
      const scene = createSceneData('Test');
      scene.id = 'scene-fixed-0000-abcd' as never;
      const e = createEntity('Box');
      e.id = 'entity-fixed-0000-abcd';
      scene.entities[e.id] = e;
      scene.rootOrder = [e.id];
      return scene;
    };
    expect(JSON.stringify(make())).toBe(JSON.stringify(make()));
  });
});
