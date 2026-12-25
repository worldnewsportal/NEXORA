import { useMemo, useState } from 'react';
import { Box, Circle, Copy, Diamond, Hexagon, Plus, Search, Sparkles, Trash2, Triangle } from 'lucide-react';
import type { Scene, SceneEntityData } from '@/engine';
import { flattenHierarchy, SHAPE_PRESETS, type ShapeName } from './sceneOps';
import type { Translator } from './types';

interface Props {
  t: Translator;
  scene: Scene;
  version: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: (kind: ShapeName | 'empty') => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

function iconForEntity(entity: SceneEntityData) {
  const comp = entity.components.find((c) => c.type === 'mesh' || c.type === 'model');
  if (!comp) return Sparkles;
  if (comp.type === 'model' || typeof comp.data.modelAssetId === 'string') return Box;
  switch (comp.data.shape) {
    case 'sphere':
      return Circle;
    case 'torus':
      return Hexagon;
    case 'octahedron':
      return Diamond;
    case 'cone':
      return Triangle;
    default:
      return Box;
  }
}

export function HierarchyPanel({ t, scene, version, selectedId, onSelect, onAdd, onDuplicate, onDelete }: Props) {
  const [search, setSearch] = useState('');
  // `version` is bumped on in-place scene mutations so the tree recomputes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entries = useMemo(() => flattenHierarchy(scene, search), [scene, search, version]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-cyan-300">{t('hierarchy')}</span>
        <span className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">{Object.keys(scene.data.entities).length}</span>
      </div>

      <div className="border-b border-white/5 p-2.5">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">{t('addEntity')}</div>
        <div className="flex flex-wrap gap-1.5">
          {SHAPE_PRESETS.map((p) => (
            <button
              key={p.shape}
              onClick={() => onAdd(p.shape)}
              className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[11px] font-semibold text-slate-200 active:scale-95"
              aria-label={`${t('add')} ${p.label}`}
            >
              <Plus size={12} className="text-cyan-300" /> {p.label}
            </button>
          ))}
          <button
            onClick={() => onAdd('empty')}
            className="flex h-9 items-center gap-1 rounded-lg border border-dashed border-white/15 px-2.5 text-[11px] font-semibold text-slate-300 active:scale-95"
            aria-label={`${t('add')} ${t('empty')}`}
          >
            <Plus size={12} className="text-slate-400" /> {t('empty')}
          </button>
        </div>
      </div>

      <div className="p-2.5 pb-1.5">
        <div className="flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-slate-950/50 px-2.5">
          <Search size={14} className="text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchEntities')}
            className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            aria-label={t('searchEntities')}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {entries.length === 0 && <div className="px-2 py-4 text-center text-xs text-slate-500">{t('noEntities')}</div>}
        {entries.map(({ entity, depth }) => {
          const Icon = iconForEntity(entity);
          const selected = entity.id === selectedId;
          const hasPhysics = entity.components.some((c) => c.type === 'physics');
          return (
            <div
              key={entity.id}
              className={`group mb-0.5 flex items-center gap-1 rounded-lg border pe-1 transition-colors ${selected ? 'border-cyan-400/50 bg-cyan-400/10' : 'border-transparent hover:bg-white/[0.03]'}`}
              style={{ paddingInlineStart: `${8 + depth * 14}px` }}
            >
              <button
                onClick={() => onSelect(entity.id)}
                className="flex h-11 min-w-0 flex-1 items-center gap-2 text-start"
                aria-pressed={selected}
                aria-label={`${t('hierarchy')}: ${entity.name}`}
              >
                <Icon size={14} className={selected ? 'text-cyan-300' : 'text-slate-500'} />
                <span className={`truncate text-xs font-medium ${selected ? 'text-white' : 'text-slate-300'}`}>{entity.name}</span>
                {hasPhysics && <span className="rounded border border-violet-400/40 px-1 font-mono text-[8px] uppercase text-violet-300">phys</span>}
                {!entity.enabled && <span className="rounded border border-white/15 px-1 font-mono text-[8px] uppercase text-slate-500">off</span>}
              </button>
              {selected && (
                <>
                  <button
                    onClick={() => onDuplicate(entity.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-cyan-200"
                    aria-label={`${t('duplicate')} ${entity.name}`}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    onClick={() => onDelete(entity.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                    aria-label={`${t('delete')} ${entity.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
