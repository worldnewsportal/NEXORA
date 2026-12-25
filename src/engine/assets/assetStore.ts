import { generateId, isValidIdFormat } from '../core/ids';

export type AssetKind = 'model' | 'image' | 'audio' | 'other';

export interface AssetMeta {
  id: string;
  name: string;
  kind: AssetKind;
  mimeType: string;
  sizeBytes: number;
  hash: string;
  addedAt: number;
}

export interface StoredAsset extends AssetMeta {
  data: ArrayBuffer;
}

/** Asset blob persistence (project-relative metadata lives in manifest.assetRegistry). */
export interface AssetStorage {
  put(asset: StoredAsset): Promise<void>;
  get(id: string): Promise<StoredAsset | null>;
  delete(id: string): Promise<void>;
  list(): Promise<StoredAsset[]>;
}

export class MemoryAssetStore implements AssetStorage {
  private map = new Map<string, StoredAsset>();
  async put(asset: StoredAsset): Promise<void> {
    this.map.set(asset.id, asset);
  }
  async get(id: string): Promise<StoredAsset | null> {
    return this.map.get(id) ?? null;
  }
  async delete(id: string): Promise<void> {
    this.map.delete(id);
  }
  async list(): Promise<StoredAsset[]> {
    return [...this.map.values()];
  }
}

/** IndexedDB-backed asset store for offline browser/WebView usage (blobs not limited to 5 MB localStorage). */
export class IndexedDbAssetStore implements AssetStorage {
  constructor(private readonly dbName = 'nexora-assets', private readonly storeName = 'assets') {}

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not available in this environment'));
        return;
      }
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) db.createObjectStore(this.storeName, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open asset database'));
    });
  }

  private async tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.openDb();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(this.storeName, mode);
        const req = run(tx.objectStore(this.storeName));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Asset database request failed'));
      });
    } finally {
      db.close();
    }
  }

  async put(asset: StoredAsset): Promise<void> {
    await this.tx('readwrite', (store) => store.put(asset) as IDBRequest<IDBValidKey>);
  }
  async get(id: string): Promise<StoredAsset | null> {
    const value = await this.tx<StoredAsset | undefined>('readonly', (store) => store.get(id) as IDBRequest<StoredAsset | undefined>);
    return value ?? null;
  }
  async delete(id: string): Promise<void> {
    await this.tx('readwrite', (store) => store.delete(id) as IDBRequest<undefined>);
  }
  async list(): Promise<StoredAsset[]> {
    return this.tx<StoredAsset[]>('readonly', (store) => store.getAll() as IDBRequest<StoredAsset[]>);
  }
}

export function kindForFile(name: string, mimeType: string): AssetKind {
  const lower = name.toLowerCase();
  if (lower.endsWith('.glb') || lower.endsWith('.gltf')) return 'model';
  if (mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|ktx2)$/i.test(lower)) return 'image';
  if (mimeType.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(lower)) return 'audio';
  return 'other';
}

export const MAX_ASSET_BYTES = 40 * 1024 * 1024;

/** SHA-256 content hash hex (falls back to FNV-1a when SubtleCrypto is unavailable). */
export async function hashBytes(data: ArrayBuffer): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', data);
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* fall through */
  }
  const bytes = new Uint8Array(data);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface ImportAssetResult {
  asset: StoredAsset;
  duplicateOf: string | null;
}

/** Store an imported file; detects duplicates by content hash (returns existing asset). */
export async function importAssetFile(
  file: { name: string; mimeType: string; data: ArrayBuffer },
  store: AssetStorage,
  existing: AssetMeta[] = [],
  now: number = Date.now(),
): Promise<ImportAssetResult> {
  const sizeBytes = file.data.byteLength;
  if (!file.name || file.name.length > 200) throw new Error('Invalid asset file name');
  if (sizeBytes === 0) throw new Error('Asset file is empty');
  if (sizeBytes > MAX_ASSET_BYTES) throw new Error(`Asset is too large (${(sizeBytes / 1048576).toFixed(1)} MB > ${MAX_ASSET_BYTES / 1048576} MB limit)`);
  const hash = await hashBytes(file.data);
  const dup = existing.find((a) => a.hash === hash);
  if (dup) {
    const stored = await store.get(dup.id);
    if (stored) return { asset: stored, duplicateOf: dup.id };
  }
  const mimeType = file.mimeType || 'application/octet-stream';
  const asset: StoredAsset = {
    id: generateId('asset'),
    name: file.name,
    kind: kindForFile(file.name, mimeType),
    mimeType,
    sizeBytes,
    hash,
    addedAt: now,
    data: file.data,
  };
  if (!isValidIdFormat(asset.id, 'asset')) throw new Error('Generated invalid asset id');
  await store.put(asset);
  return { asset, duplicateOf: null };
}

export function assetMeta(asset: StoredAsset): AssetMeta {
  return {
    id: asset.id,
    name: asset.name,
    kind: asset.kind,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    hash: asset.hash,
    addedAt: asset.addedAt,
  };
}
