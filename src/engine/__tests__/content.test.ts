import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCHIVE_FORMAT,
  assetMeta,
  buildProjectArchive,
  disposeModel,
  fitModelToSize,
  hashBytes,
  importAssetFile,
  kindForFile,
  MAX_ASSET_BYTES,
  MemoryAssetStore,
  parseModel,
  readProjectArchive,
  validateModelBytes,
  type AssetMeta,
  type StoredAsset,
} from '@/engine';
import { createBundle, createSceneForTemplate, newProjectId } from '@/runtime/templates';
import { zipSync, strToU8 } from 'fflate';

const bytes = (s: string): ArrayBuffer => new TextEncoder().encode(s).buffer as ArrayBuffer;

function triangleGlbJson(): ArrayBuffer {
  const positions = new Float32Array([-1, -1, 0, 1, -1, 0, 0, 1, 0]);
  const b64 = Buffer.from(positions.buffer).toString('base64');
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Tri' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-1, -1, 0],
        max: [1, 1, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${b64}` }],
  };
  return bytes(JSON.stringify(json));
}

describe('Asset store', () => {
  it('imports files into a memory store, hashes content and detects duplicates', async () => {
    const store = new MemoryAssetStore();
    const data = bytes('hello nexora');
    const h1 = await hashBytes(data);
    const h2 = await hashBytes(data.slice(0));
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).toBe(h2);
    expect(await hashBytes(bytes('different'))).not.toBe(h1);

    const first = await importAssetFile({ name: 'crate.glb', mimeType: 'model/gltf-binary', data }, store, [], 1000);
    expect(first.duplicateOf).toBeNull();
    expect(first.asset.id).toMatch(/^asset-/);
    expect(first.asset.kind).toBe('model');
    expect(first.asset.sizeBytes).toBe(data.byteLength);
    expect(first.asset.addedAt).toBe(1000);
    const meta: AssetMeta = assetMeta(first.asset);
    expect('data' in meta).toBe(false);

    const second = await importAssetFile({ name: 'copy.glb', mimeType: 'model/gltf-binary', data: data.slice(0) }, store, [meta]);
    expect(second.duplicateOf).toBe(first.asset.id);
    expect(second.asset.id).toBe(first.asset.id);
    expect(await store.list()).toHaveLength(1);

    const stored = await store.get(first.asset.id);
    expect(stored?.data.byteLength).toBe(data.byteLength);
    await store.delete(first.asset.id);
    expect(await store.get(first.asset.id)).toBeNull();
  });

  it('rejects empty, oversized and badly named files, and classifies kinds by extension/MIME', async () => {
    const store = new MemoryAssetStore();
    await expect(importAssetFile({ name: 'empty.bin', mimeType: '', data: new ArrayBuffer(0) }, store)).rejects.toThrow(/empty/);
    await expect(
      importAssetFile({ name: 'huge.bin', mimeType: '', data: { byteLength: MAX_ASSET_BYTES + 1 } as ArrayBuffer }, store),
    ).rejects.toThrow(/too large/);
    await expect(importAssetFile({ name: '', mimeType: '', data: bytes('x') }, store)).rejects.toThrow(/file name/);
    await expect(importAssetFile({ name: 'a'.repeat(201), mimeType: '', data: bytes('x') }, store)).rejects.toThrow(/file name/);
    expect(kindForFile('scene.GLB', 'application/octet-stream')).toBe('model');
    expect(kindForFile('scene.gltf', '')).toBe('model');
    expect(kindForFile('brick.png', 'image/png')).toBe('image');
    expect(kindForFile('x', 'image/webp')).toBe('image');
    expect(kindForFile('jump.mp3', '')).toBe('audio');
    expect(kindForFile('x', 'audio/ogg')).toBe('audio');
    expect(kindForFile('notes.txt', 'text/plain')).toBe('other');
  });
});

describe('glTF import validation & parsing', () => {
  it('validates GLB magic/version and rejects unknown or tiny files', () => {
    expect(validateModelBytes('x.glb', new ArrayBuffer(4))).toMatchObject({ ok: false, format: 'unknown' });
    expect(validateModelBytes('x.glb', bytes('not a glb at all') as ArrayBuffer)).toMatchObject({ ok: false });
    const glb = new ArrayBuffer(16);
    const view = new Uint8Array(glb);
    view.set([0x67, 0x6c, 0x54, 0x46]); // 'glTF'
    new DataView(glb).setUint32(4, 2, true);
    expect(validateModelBytes('x.glb', glb)).toEqual({ ok: true, format: 'glb' });
    new DataView(glb).setUint32(4, 1, true);
    expect(validateModelBytes('x.glb', glb).ok).toBe(false);
    expect(validateModelBytes('x.gltf', bytes('{"asset":{"version":"2.0"}}'))).toEqual({ ok: true, format: 'gltf' });
    expect(validateModelBytes('x.obj', bytes('v 1 2 3\n'))).toMatchObject({ ok: false });
  });

  beforeAll(() => {
    // three's FileLoader dispatches ProgressEvent, which Node does not provide.
    if (typeof (globalThis as { ProgressEvent?: unknown }).ProgressEvent === 'undefined') {
      class NodeProgressEvent extends Event {
        readonly lengthComputable = false;
        readonly loaded = 0;
        readonly total = 0;
        constructor(type: string) {
          super(type);
        }
      }
      (globalThis as { ProgressEvent?: unknown }).ProgressEvent = NodeProgressEvent;
    }
  });

  it('parses a minimal embedded glTF triangle without network access', async () => {
    const data = triangleGlbJson();
    expect(validateModelBytes('tri.gltf', data)).toEqual({ ok: true, format: 'gltf' });
    const model = await parseModel('tri.gltf', data);
    expect(model.stats.meshes).toBe(1);
    expect(model.stats.triangles).toBe(1);
    expect(model.stats.materials).toBeGreaterThanOrEqual(1);
    expect(model.stats.warnings).toEqual([]);
    expect(model.object.children.length).toBeGreaterThan(0);
    fitModelToSize(model.object, 2);
    disposeModel(model.object);
    await expect(parseModel('bad.gltf', bytes('{"not":"gltf"}'))).rejects.toThrow(/Failed to parse model/);
  });
});

describe('Project archive (.nexora zip)', () => {
  function sample() {
    const scene = createSceneForTemplate('starter', 'World 01');
    const projectId = newProjectId();
    const bundle = createBundle(projectId, 'Archive Test', scene, 'balanced');
    const assetBytes = bytes('gltf-asset-payload');
    const asset: StoredAsset = {
      id: 'asset-12345678',
      name: 'model.glb',
      kind: 'model',
      mimeType: 'model/gltf-binary',
      sizeBytes: assetBytes.byteLength,
      hash: 'deadbeef',
      addedAt: 42,
      data: assetBytes,
    };
    bundle.manifest.assetRegistry = [{ id: asset.id, name: asset.name, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes, addedAt: asset.addedAt }];
    return { bundle, asset, projectId };
  }

  it('round-trips project bundle and asset blobs', () => {
    const { bundle, asset } = sample();
    const zip = buildProjectArchive(bundle, [asset], 777);
    expect(zip).toBeInstanceOf(Uint8Array);
    const parsed = readProjectArchive(zip);
    expect(parsed.bundle.manifest.projectId).toBe(bundle.manifest.projectId);
    expect(parsed.bundle.manifest.name).toBe('Archive Test');
    expect(Object.keys(parsed.bundle.scenes)).toEqual(Object.keys(bundle.scenes));
    expect(parsed.assets).toHaveLength(1);
    expect(parsed.assets[0].id).toBe(asset.id);
    expect(new TextDecoder().decode(new Uint8Array(parsed.assets[0].data))).toBe('gltf-asset-payload');
    expect(parsed.bundle).toEqual(bundle);
  });

  it('rejects missing archive parts, wrong format and missing referenced assets', () => {
    expect(() => readProjectArchive(new Uint8Array(bytes('not a zip')))).toThrow();
    const { bundle } = sample();
    const noProject = zipSync({ 'archive.json': strToU8(JSON.stringify({ format: ARCHIVE_FORMAT, assets: [] })) });
    expect(() => readProjectArchive(noProject)).toThrow(/missing project\.json/);
    const wrongFormat = zipSync({
      'archive.json': strToU8(JSON.stringify({ format: 'other/1', assets: [] })),
      'project.json': strToU8(JSON.stringify(bundle)),
    });
    expect(() => readProjectArchive(wrongFormat)).toThrow(/Unsupported archive format/);
    // bundle references an asset but the archive has none.
    const missingAsset = zipSync({
      'archive.json': strToU8(JSON.stringify({ format: ARCHIVE_FORMAT, assets: [] })),
      'project.json': strToU8(JSON.stringify(bundle)),
    });
    expect(() => readProjectArchive(missingAsset)).toThrow(/missing referenced asset/);
  });

  it('rejects path traversal entries, too many entries and malformed JSON', () => {
    const { bundle } = sample();
    const baseIndex = JSON.stringify({ format: ARCHIVE_FORMAT, assets: [] });
    const evil = zipSync({
      '../evil.txt': strToU8('x'),
      'project.json': strToU8(JSON.stringify(bundle)),
      'archive.json': strToU8(baseIndex),
    });
    expect(() => readProjectArchive(evil)).toThrow(/Unsafe archive path/);
    const abs = zipSync({
      '/etc/passwd': strToU8('x'),
      'project.json': strToU8(JSON.stringify(bundle)),
      'archive.json': strToU8(baseIndex),
    });
    expect(() => readProjectArchive(abs)).toThrow(/Unsafe archive path/);
    const files: Record<string, Uint8Array> = {
      'project.json': strToU8(JSON.stringify(bundle)),
      'archive.json': strToU8(baseIndex),
    };
    for (let i = 0; i < 600; i++) files[`assets/junk-${i}`] = strToU8('x');
    const many = zipSync(files);
    expect(() => readProjectArchive(many)).toThrow(/too many entries/);
    const badJson = zipSync({ 'project.json': strToU8('{nope'), 'archive.json': strToU8(baseIndex) });
    expect(() => readProjectArchive(badJson)).toThrow(/not valid JSON/);
  });

  it('refuses to export an invalid project bundle', () => {
    const scene = createSceneForTemplate('starter');
    const bundle = createBundle(newProjectId(), 'Bad', scene);
    bundle.scenes = {};
    expect(() => buildProjectArchive(bundle, [])).toThrow(/Cannot export invalid project/);
  });
});
