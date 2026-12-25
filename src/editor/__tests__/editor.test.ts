import { describe, expect, it } from 'vitest';
import {
  PROJECT_FORMAT_VERSION,
  QUALITY_TIERS,
  Scene,
  TIER_SETTINGS,
  resolveTierSettings,
  tierForDevice,
  validateProjectBundle,
  validateScene,
  type SceneEntityData,
} from '@/engine';
import {
  addEmptyEntity,
  addModelEntity,
  addPhysicsComponent,
  addPrimitiveEntity,
  deleteEntity,
  duplicateEntity,
  flattenHierarchy,
  removeComponent,
  renameEntity,
  reparentEntity,
  restoreScene,
  SHAPE_PRESETS,
  snapshotScene,
  wouldCreateCycle,
} from '@/editor/sceneOps';
import { History } from '@/editor/history';
import { LANGUAGES, dirFor, translate, TRANSLATION_KEYS } from '@/editor/i18n';
import { createBundle, createManifest, createSceneForTemplate, TEMPLATES } from '@/runtime/templates';

describe('sceneOps', () => {
  it('adds primitives with mesh components and produces valid scenes', () => {
    const scene = new Scene();
    for (const preset of SHAPE_PRESETS) {
      const e = addPrimitiveEntity(scene, preset.shape, `My ${preset.shape}`, '#22d3ee', [1, 2, 3], 1.2, 0.5);
      expect(e.components).toHaveLength(1);
      expect(e.components[0].type).toBe('mesh');
      expect(e.components[0].data.shape).toBe(preset.shape);
      expect(e.transform.position).toEqual([1, 2, 3]);
      expect(e.transform.scale).toEqual([1.2, 1.2, 1.2]);
    }
    const empty = addEmptyEntity(scene);
    expect(empty.components).toHaveLength(0);
    expect(scene.validate().valid).toBe(true);
    expect(validateScene(scene.data).valid).toBe(true);
  });

  it('renames, reparents and blocks cycles', () => {
    const scene = new Scene();
    const a = addEmptyEntity(scene, 'A');
    const b = addEmptyEntity(scene, 'B');
    const c = addEmptyEntity(scene, 'C');
    expect(renameEntity(scene, a.id, '  Renamed  ')).toBe(true);
    expect(a.name).toBe('Renamed');
    expect(renameEntity(scene, a.id, '   ')).toBe(false);
    expect(renameEntity(scene, 'missing', 'x')).toBe(false);

    expect(reparentEntity(scene, b.id, a.id)).toEqual({ ok: true });
    expect(b.parent).toBe(a.id);
    expect(a.children).toEqual([b.id]);
    expect(scene.data.rootOrder).toEqual([a.id, c.id]);
    expect(reparentEntity(scene, c.id, b.id).ok).toBe(true);
    expect(b.children).toEqual([c.id]);

    expect(wouldCreateCycle(scene, a.id, b.id)).toBe(true);
    expect(wouldCreateCycle(scene, a.id, c.id)).toBe(true);
    expect(wouldCreateCycle(scene, a.id, a.id)).toBe(true);
    expect(wouldCreateCycle(scene, a.id, null)).toBe(false);
    expect(reparentEntity(scene, a.id, b.id).ok).toBe(false);
    expect(reparentEntity(scene, a.id, c.id).ok).toBe(false);
    expect(a.parent).toBeNull();
    expect(reparentEntity(scene, a.id, 'missing').ok).toBe(false);

    // Reparent back to root.
    expect(reparentEntity(scene, b.id, null).ok).toBe(true);
    expect(b.parent).toBeNull();
    expect(a.children).toEqual([]);
    expect(scene.data.rootOrder).toContain(b.id);
    expect(reparentEntity(scene, b.id, null).ok).toBe(true); // no-op
  });

  it('duplicates an entity with fresh IDs and deletes subtrees', () => {
    const scene = new Scene();
    const src = addPrimitiveEntity(scene, 'box', 'Box', '#ffffff', [0, 0, 0]);
    addPhysicsComponent(src, { bodyType: 'static', collider: 'sphere', sensor: true });
    const copy = duplicateEntity(scene, src.id)!;
    expect(copy.id).not.toBe(src.id);
    expect(copy.name).toBe('Box Copy');
    expect(copy.components.map((c) => c.type)).toEqual(['mesh', 'physics']);
    expect(copy.components[0].id).not.toBe(src.components[0].id);
    expect(copy.components[1].data.collider).toBe('sphere');
    // Mutating copy does not affect source.
    copy.components[0].data.color = '#000000';
    expect(src.components[0].data.color).toBe('#ffffff');
    expect(scene.data.entities[copy.id]).toBeDefined();

    // Deleting a parent removes descendants.
    const child = addEmptyEntity(scene, 'Child');
    reparentEntity(scene, child.id, src.id);
    expect(deleteEntity(scene, src.id)).toBe(true);
    expect(scene.data.entities[src.id]).toBeUndefined();
    expect(scene.data.entities[child.id]).toBeUndefined();
    expect(scene.data.rootOrder).not.toContain(src.id);
    expect(deleteEntity(scene, 'nope')).toBe(false);
    expect(duplicateEntity(scene, 'nope')).toBeNull();
  });

  it('manages physics and model components', () => {
    const scene = new Scene();
    const e: SceneEntityData = addPrimitiveEntity(scene, 'sphere');
    const comp = addPhysicsComponent(e, { bodyType: 'dynamic', collider: 'sphere', size: 0.4, friction: 0.2, restitution: 0.8 });
    expect(comp.type).toBe('physics');
    addPhysicsComponent(e, { restitution: 0.3 });
    expect(e.components.filter((c) => c.type === 'physics')).toHaveLength(1);
    expect(e.components.find((c) => c.type === 'physics')!.data.restitution).toBe(0.3);
    removeComponent(e, 'physics');
    expect(e.components.some((c) => c.type === 'physics')).toBe(false);

    const m = addModelEntity(scene, 'asset-12345678', 'Hero');
    expect(m.components[0].type).toBe('model');
    expect(m.components[0].data.modelAssetId).toBe('asset-12345678');
    expect(scene.validate().valid).toBe(true);
  });

  it('flattens hierarchy depth-first respecting filter and returns snapshots', () => {
    const scene = createSceneForTemplate('starter');
    const all = flattenHierarchy(scene);
    expect(all).toHaveLength(Object.keys(scene.data.entities).length);
    expect(all.every((e) => e.depth === 0)).toBe(true);

    const parent = addEmptyEntity(scene, 'Group');
    const child = addPrimitiveEntity(scene, 'box', 'Nested Box', '#fff', [0, 0, 0]);
    reparentEntity(scene, child.id, parent.id);
    const flat = flattenHierarchy(scene);
    const idxParent = flat.findIndex((e) => e.entity.id === parent.id);
    const idxChild = flat.findIndex((e) => e.entity.id === child.id);
    expect(idxChild).toBe(idxParent + 1);
    expect(flat[idxChild].depth).toBe(1);

    // Match is case-insensitive and keeps descendants of a matched parent.
    const filtered = flattenHierarchy(scene, 'group');
    expect(filtered.map((e) => e.entity.name)).toEqual(['Group', 'Nested Box']);
    const none = flattenHierarchy(scene, 'zzz-not-there');
    expect(none).toHaveLength(0);

    const snap = snapshotScene(scene);
    const restored = restoreScene(snap);
    expect(snapshotScene(restored)).toBe(snap);
    expect(restored).not.toBe(scene);
    expect(restored.data.entities[child.id].name).toBe('Nested Box');
  });
});

describe('History (undo/redo)', () => {
  it('supports undo, redo, branching and clearing', () => {
    const h = new History(3);
    expect(h.canUndo).toBe(false);
    expect(h.undo('s')).toBeNull();
    h.push('A', 's0');
    h.push('B', 's1');
    expect(h.canUndo).toBe(true);
    expect(h.undoLabel).toBe('B');
    const u1 = h.undo('s2');
    expect(u1).toEqual({ label: 'B', snapshot: 's1' });
    expect(h.canRedo).toBe(true);
    expect(h.redoLabel).toBe('B');
    const r1 = h.redo('s1');
    expect(r1).toEqual({ label: 'B', snapshot: 's2' });
    expect(h.canRedo).toBe(false);
    // New action clears the redo stack and enforces the limit.
    h.push('C', 's2');
    h.push('D', 's3');
    h.push('E', 's4');
    expect(h.size).toBe(3);
    expect(h.undo('s5')?.label).toBe('E');
    expect(h.undo('s4')?.label).toBe('D');
    expect(h.undo('s3')?.label).toBe('C');
    expect(h.undo('s2')).toBeNull(); // A and B were trimmed
    h.clear();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });

  it('coalesces rapid edits sharing a key', () => {
    const now = 1000;
    const h = new History();
    h.push('Slider', 'v0', 'slider:1', now);
    h.push('Slider', 'v1', 'slider:1', now + 200); // merged
    h.push('Slider', 'v2', 'slider:1', now + 400); // merged
    expect(h.size).toBe(1);
    h.push('Slider', 'v3', 'slider:1', now + 2000); // outside window => new step
    expect(h.size).toBe(2);
    h.push('Other', 'v4', 'other:1', now + 2100);
    expect(h.size).toBe(3);
    // Undo resets coalescing key.
    h.undo('v5');
    h.push('Slider', 'v5', 'slider:1', now + 2200);
    expect(h.size).toBe(3);
  });
});

describe('Quality tiers', () => {
  it('defines monotonic presets for every tier', () => {
    expect(QUALITY_TIERS).toEqual(['low', 'balanced', 'high', 'experimental']);
    for (const tier of QUALITY_TIERS) {
      const s = TIER_SETTINGS[tier];
      expect(s.maxPixelRatio).toBeGreaterThan(0);
      expect(s.pixelRatioScale).toBeGreaterThan(0);
      expect(s.maxDrawCalls).toBeGreaterThan(0);
      expect(s.maxTriangles).toBeGreaterThan(0);
      expect(s.maxParticles).toBeGreaterThan(0);
      expect(s.shadowMapSize).toBeGreaterThanOrEqual(512);
    }
    expect(TIER_SETTINGS.low.shadows).toBe(false);
    expect(TIER_SETTINGS.low.antialias).toBe(false);
    expect(TIER_SETTINGS.balanced.shadows).toBe(true);
    expect(TIER_SETTINGS.experimental.postProcessing).toBe(true);
    expect(TIER_SETTINGS.high.maxTriangles).toBeGreaterThan(TIER_SETTINGS.balanced.maxTriangles);
    expect(TIER_SETTINGS.balanced.maxTriangles).toBeGreaterThan(TIER_SETTINGS.low.maxTriangles);
  });

  it('resolves overrides and picks a device recommendation', () => {
    const base = TIER_SETTINGS.balanced;
    const merged = resolveTierSettings('balanced', { shadows: false, pixelRatioScale: 0.5 });
    expect(merged.shadows).toBe(false);
    expect(merged.pixelRatioScale).toBe(0.5);
    expect(merged.maxTriangles).toBe(base.maxTriangles);
    expect(TIER_SETTINGS.balanced.shadows).toBe(true); // not mutated
    expect(resolveTierSettings('high')).toEqual(TIER_SETTINGS.high);

    expect(tierForDevice(2048, false, null)).toBe('low');
    expect(tierForDevice(8192, false, 4)).toBe('low');
    expect(tierForDevice(8192, true, 8)).toBe('high');
    expect(tierForDevice(8192, true, 4)).toBe('low');
    expect(tierForDevice(8192, false, null)).toBe('balanced');
    expect(tierForDevice(8192, true, null)).toBe('high');
  });
});

describe('i18n', () => {
  it('provides English and Arabic with full key coverage and RTL direction', () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(['en', 'ar']);
    expect(dirFor('en')).toBe('ltr');
    expect(dirFor('ar')).toBe('rtl');
    for (const key of TRANSLATION_KEYS) {
      expect(translate('en', key)).toBeTruthy();
      expect(translate('ar', key)).toBeTruthy();
      // Arabic dictionary still translates (untranslated keys would fall back to English value in en).
      if (key !== 'appName') expect(translate('ar', key)).not.toBe(translate('en', key));
    }
    expect(translate('en', 'missing.key')).toBe('missing.key');
    expect(translate('en', 'saved', {})).toBe('Saved');
    const withVars = translate('en', 'saved') + ' {n}';
    expect(withVars.replace('{n}', '3')).toBe('Saved 3');
  });
});

describe('project templates', () => {
  it('creates a valid starter scene with primitives', () => {
    const scene = createSceneForTemplate('starter', 'My World');
    expect(scene.name).toBe('My World');
    expect(Object.keys(scene.data.entities)).toHaveLength(5);
    expect(scene.data.rootOrder).toHaveLength(5);
    expect(scene.validate().valid).toBe(true);
  });

  it('creates a valid arena scene with physics bodies', () => {
    const scene = createSceneForTemplate('arena');
    const entities = Object.values(scene.data.entities);
    expect(entities.length).toBeGreaterThanOrEqual(9);
    const withPhysics = entities.filter((e) => e.components.some((c) => c.type === 'physics'));
    expect(withPhysics.length).toBeGreaterThanOrEqual(5);
    expect(withPhysics.some((e) => e.components.find((c) => c.type === 'physics')!.data.bodyType === 'dynamic')).toBe(true);
    expect(withPhysics.some((e) => e.components.find((c) => c.type === 'physics')!.data.bodyType === 'static')).toBe(true);
    expect(scene.validate().valid).toBe(true);
  });

  it('creates an empty scene and bundles that pass manifest/bundle validation', () => {
    const empty = createSceneForTemplate('empty');
    expect(Object.keys(empty.data.entities)).toHaveLength(0);
    expect(empty.validate().valid).toBe(true);
    expect(TEMPLATES.map((t) => t.id)).toEqual(['starter', 'arena', 'empty']);

    for (const template of TEMPLATES) {
      const scene = createSceneForTemplate(template.id);
      const manifest = createManifest('project-12345678', 'Test', scene);
      expect(manifest.kind).toBe('nexora.project');
      expect(manifest.formatVersion).toBe(PROJECT_FORMAT_VERSION);
      expect(manifest.startupSceneId).toBe(scene.id);
      expect(manifest.engineRange).toEqual({ min: 1, max: PROJECT_FORMAT_VERSION });
      const bundle = createBundle('project-12345678', 'Test', scene, 'high');
      expect(bundle.manifest.quality).toBe('high');
      expect(Object.keys(bundle.scenes)).toEqual([scene.id]);
      expect(validateProjectBundle(bundle).valid).toBe(true);
    }
  });
});
