import { useEffect, useState } from 'react';
import { Box, Copy, Diamond, Palette, RotateCw, SlidersHorizontal, Trash2, Triangle, Circle, Hexagon } from 'lucide-react';
import type { Scene, SceneEntityData } from '@/engine';
import { PALETTE, SHAPE_PRESETS, wouldCreateCycle, type ShapeName } from './sceneOps';
import type { Translator } from './types';

export type TransformField = 'posX' | 'posY' | 'posZ' | 'rotY' | 'scaleX' | 'scaleY' | 'scaleZ';

interface Props {
  t: Translator;
  scene: Scene;
  entity: SceneEntityData | null;
  selectedId: string | null;
  onRename: (name: string) => void;
  onSetParent: (parentId: string | null) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onTransform: (field: TransformField, value: number, coalesceKey: string) => void;
  onMeshData: (key: string, value: unknown, coalesceKey?: string) => void;
  onShapeChange: (shape: ShapeName) => void;
  onPhysicsChange: (patch: Record<string, unknown>, coalesceKey?: string) => void;
  onAddPhysics: () => void;
  onRemovePhysics: () => void;
  onToggleEnabled: () => void;
}

function yawDegFromQuat(q: [number, number, number, number]): number {
  const [x, y, z, w] = q;
  return Math.round((Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + x * x)) * 180) / Math.PI);
}

export function InspectorPanel({
  t,
  scene,
  entity,
  selectedId,
  onRename,
  onSetParent,
  onDuplicate,
  onDelete,
  onTransform,
  onMeshData,
  onShapeChange,
  onPhysicsChange,
  onAddPhysics,
  onRemovePhysics,
  onToggleEnabled,
}: Props) {
  const [name, setName] = useState(entity?.name ?? '');
  useEffect(() => {
    setName(entity?.name ?? '');
  }, [entity?.id, entity?.name]);

  if (!entity || !selectedId) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-1.5 border-b border-white/5 px-3 py-2 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
          <SlidersHorizontal size={13} /> {t('inspector')}
        </div>
        <div className="flex flex-1 items-center justify-center p-6 text-center text-xs leading-relaxed text-slate-500">{t('noSelection')}</div>
      </div>
    );
  }

  const meshComp = entity.components.find((c) => c.type === 'mesh' || c.type === 'model');
  const physicsComp = entity.components.find((c) => c.type === 'physics');
  const modelAssetId = typeof meshComp?.data.modelAssetId === 'string' ? (meshComp.data.modelAssetId as string) : null;
  const parentOptions = Object.values(scene.data.entities).filter((e) => e.id !== entity.id && !wouldCreateCycle(scene, entity.id, e.id));
  const [px, py, pz] = entity.transform.position;
  const [sx, sy, sz] = entity.transform.scale;
  const yaw = yawDegFromQuat(entity.transform.rotation);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-white/5 px-3 py-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
          <SlidersHorizontal size={13} /> {t('inspector')}
        </span>
        <div className="flex items-center gap-1">
          <button onClick={onDuplicate} className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 active:scale-95" aria-label={t('duplicate')}>
            <Copy size={14} />
          </button>
          <button onClick={onDelete} className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-400/30 text-rose-300 active:scale-95" aria-label={t('delete')}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 pb-6">
        {/* Identity */}
        <section className="space-y-2">
          <Field label={t('name')}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                if (name.trim() && name.trim() !== entity.name) onRename(name.trim());
                else setName(entity.name);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
              aria-label={t('name')}
            />
          </Field>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <span className="text-xs text-slate-300">{t('parent')}</span>
            <select
              value={entity.parent ?? ''}
              onChange={(e) => onSetParent(e.target.value || null)}
              className="h-9 max-w-[60%] rounded-lg border border-white/10 bg-slate-950/80 px-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
              aria-label={t('parent')}
            >
              <option value="">{t('none')}</option>
              {parentOptions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Transform */}
        <Section icon={<RotateCw size={13} />} title={t('transform')}>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('position')}</div>
          <Slider label="X" value={px} min={-8} max={8} step={0.05} onChange={(v) => onTransform('posX', v, `posX:${entity.id}`)} />
          <Slider label="Y" value={py} min={-8} max={8} step={0.05} onChange={(v) => onTransform('posY', v, `posY:${entity.id}`)} />
          <Slider label="Z" value={pz} min={-8} max={8} step={0.05} onChange={(v) => onTransform('posZ', v, `posZ:${entity.id}`)} />
          <div className="mb-1 mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('rotation')}</div>
          <Slider label="Y" value={yaw} min={-180} max={180} step={1} unit="°" onChange={(v) => onTransform('rotY', v, `rotY:${entity.id}`)} />
          <div className="mb-1 mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('scale')}</div>
          <Slider label="X" value={sx} min={0.2} max={3} step={0.05} onChange={(v) => onTransform('scaleX', v, `scaleX:${entity.id}`)} />
          <Slider label="Y" value={sy} min={0.2} max={3} step={0.05} onChange={(v) => onTransform('scaleY', v, `scaleY:${entity.id}`)} />
          <Slider label="Z" value={sz} min={0.2} max={3} step={0.05} onChange={(v) => onTransform('scaleZ', v, `scaleZ:${entity.id}`)} />
        </Section>

        {/* Mesh / material */}
        {meshComp && !modelAssetId && (
          <Section icon={<Palette size={13} />} title={t('material')}>
            <Field label={t('shape')}>
              <div className="flex flex-wrap gap-1.5">
                {SHAPE_PRESETS.map((p) => {
                  const active = meshComp.data.shape === p.shape;
                  const Icon = p.shape === 'sphere' ? Circle : p.shape === 'torus' ? Hexagon : p.shape === 'octahedron' ? Diamond : p.shape === 'cone' ? Triangle : Box;
                  return (
                    <button
                      key={p.shape}
                      onClick={() => onShapeChange(p.shape)}
                      className={`flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${active ? 'border-cyan-300 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-slate-300'}`}
                      aria-pressed={active}
                      aria-label={`${t('shape')}: ${p.label}`}
                    >
                      <Icon size={13} /> {p.label}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label={t('color')}>
              <div className="flex flex-wrap items-center gap-1.5">
                {PALETTE.map((c) => {
                  const active = String(meshComp.data.color ?? '').toLowerCase() === c.toLowerCase();
                  return (
                    <button
                      key={c}
                      onClick={() => onMeshData('color', c)}
                      className={`h-9 w-9 rounded-lg border-2 ${active ? 'border-white' : 'border-transparent'}`}
                      style={{ backgroundColor: c }}
                      aria-label={`${t('color')} ${c}`}
                      aria-pressed={active}
                    />
                  );
                })}
                <input
                  type="color"
                  value={typeof meshComp.data.color === 'string' ? meshComp.data.color : '#22d3ee'}
                  onChange={(e) => onMeshData('color', e.target.value, `color:${entity.id}`)}
                  className="h-9 w-10 cursor-pointer rounded-lg border border-white/15 bg-transparent p-0.5"
                  aria-label={t('color')}
                />
              </div>
            </Field>
            <Slider label={t('metalness')} value={num(meshComp.data.metalness, 0.55)} min={0} max={1} step={0.05} onChange={(v) => onMeshData('metalness', v, `metal:${entity.id}`)} />
            <Slider label={t('roughness')} value={num(meshComp.data.roughness, 0.25)} min={0.05} max={1} step={0.05} onChange={(v) => onMeshData('roughness', v, `rough:${entity.id}`)} />
            <Slider label={t('emissive')} value={num(meshComp.data.emissiveIntensity, 0.5)} min={0} max={2} step={0.05} onChange={(v) => onMeshData('emissiveIntensity', v, `emissive:${entity.id}`)} />
            <Slider label={t('opacity')} value={num(meshComp.data.opacity, 1)} min={0.1} max={1} step={0.05} onChange={(v) => onMeshData('opacity', v, `opacity:${entity.id}`)} />
            <Slider label={t('spin')} value={num(meshComp.data.spin, 0)} min={-3} max={3} step={0.1} onChange={(v) => onMeshData('spin', v, `spin:${entity.id}`)} />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Toggle label={t('wireframe')} checked={meshComp.data.wireframe === true} onChange={(v) => onMeshData('wireframe', v)} />
              <Toggle label={t('doubleSided')} checked={meshComp.data.doubleSided === true} onChange={(v) => onMeshData('doubleSided', v)} />
            </div>
          </Section>
        )}
        {modelAssetId && (
          <Section icon={<Box size={13} />} title={t('model')}>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-slate-300">
              <div className="truncate font-mono text-[11px] text-cyan-200">{modelAssetId}</div>
              <div className="mt-1 text-[11px] text-slate-500">glTF 2.0 model · animation clips play in the viewport</div>
            </div>
          </Section>
        )}

        {/* Physics */}
        <Section icon={<Box size={13} />} title={t('componentPhysics')}>
          {!physicsComp ? (
            <>
              <button onClick={onAddPhysics} className="h-11 w-full rounded-xl border border-violet-400/40 bg-violet-500/10 text-xs font-bold text-violet-100 active:scale-95">
                + {t('addPhysics')}
              </button>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{t('physicsHint')}</p>
            </>
          ) : (
            <div className="space-y-2.5">
              <Field label={t('bodyType')}>
                <select
                  value={String(physicsComp.data.bodyType ?? 'dynamic')}
                  onChange={(e) => onPhysicsChange({ bodyType: e.target.value })}
                  className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/80 px-2 text-xs text-slate-200"
                  aria-label={t('bodyType')}
                >
                  <option value="dynamic">{t('dynamic')}</option>
                  <option value="static">{t('static')}</option>
                  <option value="kinematic">{t('kinematic')}</option>
                </select>
              </Field>
              <Field label={t('collider')}>
                <select
                  value={String(physicsComp.data.collider ?? 'box')}
                  onChange={(e) => onPhysicsChange({ collider: e.target.value })}
                  className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/80 px-2 text-xs text-slate-200"
                  aria-label={t('collider')}
                >
                  <option value="box">{t('box')}</option>
                  <option value="sphere">{t('sphere')}</option>
                  <option value="capsule">{t('capsule')}</option>
                </select>
              </Field>
              <Slider label={t('size')} value={num(physicsComp.data.size, 0.55)} min={0.15} max={1.2} step={0.05} onChange={(v) => onPhysicsChange({ size: v }, `psize:${entity.id}`)} />
              <Slider label={t('friction')} value={num(physicsComp.data.friction, 0.7)} min={0} max={1} step={0.05} onChange={(v) => onPhysicsChange({ friction: v }, `pfric:${entity.id}`)} />
              <Slider label={t('restitution')} value={num(physicsComp.data.restitution, 0.1)} min={0} max={1} step={0.05} onChange={(v) => onPhysicsChange({ restitution: v }, `prest:${entity.id}`)} />
              <Toggle label={t('sensor')} checked={physicsComp.data.sensor === true} onChange={(v) => onPhysicsChange({ sensor: v })} />
              <button onClick={onRemovePhysics} className="h-10 w-full rounded-xl border border-white/10 text-[11px] font-semibold text-slate-400 active:scale-95">
                {t('removeComponent')}
              </button>
            </div>
          )}
        </Section>

        <button onClick={onToggleEnabled} className="h-11 w-full rounded-xl border border-white/10 text-xs font-semibold text-slate-300 active:scale-95">
          {entity.enabled ? 'Disable entity' : 'Enable entity'}
        </button>
      </div>
    </div>
  );
}

function num(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</div>
      {children}
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
      <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
        {icon} {title}
      </div>
      {children}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="mb-1.5 flex items-center gap-2 text-[11px] text-slate-300">
      <span className="w-16 shrink-0 truncate">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : min}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-9 min-w-0 flex-1 accent-cyan-400"
        aria-label={label}
      />
      <span className="w-12 shrink-0 text-end font-mono text-[10px] text-cyan-200">
        {Math.round(value * 100) / 100}
        {unit}
      </span>
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className={`flex h-10 items-center justify-between rounded-xl border px-3 text-[11px] font-semibold ${checked ? 'border-cyan-300/60 bg-cyan-400/10 text-cyan-100' : 'border-white/10 text-slate-400'}`}
    >
      {label}
      <span className={`ms-2 h-2.5 w-2.5 rounded-full ${checked ? 'bg-cyan-300' : 'bg-slate-600'}`} />
    </button>
  );
}
