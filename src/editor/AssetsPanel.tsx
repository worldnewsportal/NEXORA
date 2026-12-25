import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, FileAudio, Image as ImageIcon, PackagePlus, Trash2, Upload } from 'lucide-react';
import type { AssetMeta, AssetStorage } from '@/engine';
import type { Translator } from './types';

interface Props {
  t: Translator;
  assets: AssetMeta[];
  storage: AssetStorage | null;
  importing: boolean;
  error: string | null;
  message: string | null;
  usedIds: Set<string>;
  onImportFiles: (files: File[]) => void;
  onAddModel: (asset: AssetMeta) => void;
  onDeleteAsset: (asset: AssetMeta) => void;
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

function AssetThumb({ asset, storage }: { asset: AssetMeta; storage: AssetStorage | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let created: string | null = null;
    if (asset.kind === 'image' && storage) {
      storage
        .get(asset.id)
        .then((stored) => {
          if (!active || !stored) return;
          created = URL.createObjectURL(new Blob([stored.data], { type: stored.mimeType }));
          setUrl(created);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [asset.id, asset.kind, storage]);
  if (url) return <img src={url} alt="" className="h-12 w-12 rounded-lg border border-white/10 object-cover" />;
  const Icon = asset.kind === 'image' ? ImageIcon : asset.kind === 'audio' ? FileAudio : Box;
  const color = asset.kind === 'model' ? 'text-cyan-300' : asset.kind === 'image' ? 'text-emerald-300' : 'text-violet-300';
  return (
    <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-white/10 bg-slate-950/60">
      <Icon size={20} className={color} />
    </div>
  );
}

export function AssetsPanel({ t, assets, storage, importing, error, message, usedIds, onImportFiles, onAddModel, onDeleteAsset }: Props) {
  const [filter, setFilter] = useState<'all' | 'model' | 'image' | 'audio'>('all');
  const inputRef = useRef<HTMLInputElement>(null);
  const filtered = useMemo(() => assets.filter((a) => filter === 'all' || a.kind === filter).sort((a, b) => b.addedAt - a.addedAt), [assets, filter]);
  const filters: Array<{ id: typeof filter; label: string }> = [
    { id: 'all', label: t('filterAll') },
    { id: 'model', label: t('models') },
    { id: 'image', label: t('images') },
    { id: 'audio', label: t('audio') },
  ];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
          <PackagePlus size={13} /> {t('assets')}
        </span>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".glb,.gltf,model/gltf-binary,model/gltf+json,image/*,audio/*"
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) onImportFiles(files);
            e.target.value = '';
          }}
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={importing}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-xs font-bold text-slate-950 active:scale-95 disabled:opacity-50"
        >
          <Upload size={14} /> {importing ? t('importing') : t('importAsset')}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-white/5 px-3 py-2">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`h-8 rounded-lg border px-2.5 text-[11px] font-semibold ${filter === f.id ? 'border-cyan-300/60 bg-cyan-400/10 text-cyan-100' : 'border-white/10 text-slate-400'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {error && <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</div>}
        {message && <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{message}</div>}
        {filtered.length === 0 && !error && <p className="py-3 text-center text-xs leading-relaxed text-slate-500">{t('noAssets')}</p>}
        {filtered.map((asset) => {
          const inUse = usedIds.has(asset.id);
          return (
            <div key={asset.id} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-2">
              <AssetThumb asset={asset} storage={storage} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white">{asset.name}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono uppercase text-cyan-200">{asset.kind}</span>
                  <span>{fmtSize(asset.sizeBytes)}</span>
                  <span className="truncate font-mono text-slate-500">{asset.mimeType}</span>
                </div>
                {inUse && <div className="mt-0.5 text-[10px] text-amber-300/90">{t('assetInUse')}</div>}
              </div>
              {asset.kind === 'model' && (
                <button
                  onClick={() => onAddModel(asset)}
                  className="h-10 shrink-0 rounded-lg border border-cyan-300/40 px-2.5 text-[11px] font-bold text-cyan-100 active:scale-95"
                >
                  {t('useModel')}
                </button>
              )}
              <button
                onClick={() => onDeleteAsset(asset)}
                disabled={inUse}
                aria-label={`${t('delete')} ${asset.name}`}
                title={inUse ? t('assetInUse') : t('delete')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-400 active:scale-95 disabled:opacity-30"
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
        <p className="pt-1 text-[10px] leading-relaxed text-slate-500">
          glTF 2.0 (.gltf/.glb) models are validated on import, stored in IndexedDB, hashed for duplicate detection and tracked by
          reference. Textures inside glTF files are decoded at runtime — check mobile memory notes in docs/assets.
        </p>
      </div>
    </div>
  );
}
