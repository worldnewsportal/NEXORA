import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { isValidIdFormat } from '../core/ids';
import { validateProjectBundle, type ProjectBundle } from './projectFormat';
import type { AssetMeta, StoredAsset } from '../assets/assetStore';

export const ARCHIVE_FORMAT = 'nexora.archive/1';
export const ARCHIVE_APP_VERSION = '0.10.0';
const MAX_ENTRIES = 512;
const MAX_TOTAL_BYTES = 160 * 1024 * 1024;

interface ArchiveIndex {
  format: string;
  exportedAt: number;
  appVersion: string;
  assets: AssetMeta[];
}

/** Build a self-contained project archive: project.json + archive.json + assets/<id>. */
export function buildProjectArchive(bundle: ProjectBundle, assets: StoredAsset[], now: number = Date.now()): Uint8Array {
  const validation = validateProjectBundle(bundle);
  if (!validation.valid) throw new Error(`Cannot export invalid project: ${validation.errors.join('; ')}`);
  const files: Record<string, Uint8Array> = {};
  files['project.json'] = strToU8(JSON.stringify(bundle, null, 2));
  const index: ArchiveIndex = {
    format: ARCHIVE_FORMAT,
    exportedAt: now,
    appVersion: ARCHIVE_APP_VERSION,
    assets: assets.map((a) => ({ id: a.id, name: a.name, kind: a.kind, mimeType: a.mimeType, sizeBytes: a.sizeBytes, hash: a.hash, addedAt: a.addedAt })),
  };
  files['archive.json'] = strToU8(JSON.stringify(index, null, 2));
  for (const asset of assets) {
    if (!isValidIdFormat(asset.id, 'asset')) throw new Error(`Invalid asset id "${asset.id}"`);
    files[`assets/${asset.id}`] = new Uint8Array(asset.data);
  }
  return zipSync(files, { level: 6 });
}

function isSafeEntryName(name: string): boolean {
  if (!name || name.length > 240) return false;
  if (name.startsWith('/') || name.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(name)) return false;
  if (name.includes('\\')) return false;
  const parts = name.split('/');
  return !parts.some((p) => p === '..' || p === '.');
}

export interface ParsedProjectArchive {
  bundle: ProjectBundle;
  assets: StoredAsset[];
}

/** Read + validate an untrusted project archive. Rejects traversal paths, absurd sizes and broken references. */
export function readProjectArchive(bytes: Uint8Array): ParsedProjectArchive {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) throw new Error('Archive is empty');
  if (bytes.length > MAX_TOTAL_BYTES) throw new Error('Archive is too large');
  const rejected: string[] = [];
  let totalBytes = 0;
  let entryCount = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter(file) {
        entryCount++;
        if (entryCount > MAX_ENTRIES) throw new Error('Archive contains too many entries');
        if (!isSafeEntryName(file.name)) {
          rejected.push(file.name);
          throw new Error(`Unsafe archive path rejected: "${file.name}"`);
        }
        totalBytes += file.originalSize;
        if (file.originalSize > MAX_TOTAL_BYTES || totalBytes > MAX_TOTAL_BYTES) throw new Error('Archive expands beyond the allowed size limit');
        return true;
      },
    });
  } catch (err) {
    if (err instanceof Error && /Unsafe archive path|too many entries|allowed size limit/.test(err.message)) throw err;
    throw new Error(`Invalid archive: ${err instanceof Error ? err.message : 'failed to unzip'}`);
  }
  const projectRaw = files['project.json'];
  const indexRaw = files['archive.json'];
  if (!projectRaw) throw new Error('Archive is missing project.json');
  if (!indexRaw) throw new Error('Archive is missing archive.json');

  let bundle: ProjectBundle;
  try {
    bundle = JSON.parse(strFromU8(projectRaw)) as ProjectBundle;
  } catch {
    throw new Error('project.json is not valid JSON');
  }
  const validation = validateProjectBundle(bundle);
  if (!validation.valid) throw new Error(`Project failed validation: ${validation.errors.slice(0, 5).join('; ')}`);

  let index: ArchiveIndex;
  try {
    index = JSON.parse(strFromU8(indexRaw)) as ArchiveIndex;
  } catch {
    throw new Error('archive.json is not valid JSON');
  }
  if (index.format !== ARCHIVE_FORMAT) throw new Error(`Unsupported archive format "${String(index.format)}"`);
  if (!Array.isArray(index.assets)) throw new Error('archive.json assets must be an array');
  const assets: StoredAsset[] = [];
  for (const meta of index.assets) {
    if (!isValidIdFormat(meta?.id, 'asset')) throw new Error('Archive contains an asset with an invalid id');
    const data = files[`assets/${meta.id}`];
    if (!data) throw new Error(`Archive is missing data for asset "${meta.id}"`);
    assets.push({ ...meta, data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer });
  }
  // Every asset referenced by the manifest must be present in the archive.
  const known = new Set(assets.map((a) => a.id));
  for (const ref of bundle.manifest.assetRegistry) {
    if (!known.has(ref.id)) throw new Error(`Archive is missing referenced asset "${ref.name}"`);
  }
  void rejected;
  return { bundle, assets };
}
