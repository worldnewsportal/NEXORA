import { useRef, useState } from 'react';
import { Archive, Download, FolderOpen, Plus, Trash2, Upload, X } from 'lucide-react';
import type { ProjectIndexEntry } from '@/engine';
import { TEMPLATES, type TemplateId } from '@/runtime/templates';
import type { Translator } from './types';

interface Props {
  open: boolean;
  t: Translator;
  projects: ProjectIndexEntry[];
  activeId: string | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onOpenProject: (entry: ProjectIndexEntry) => void;
  onCreateProject: (name: string, template: TemplateId) => void;
  onDeleteProject: (entry: ProjectIndexEntry) => void;
  onImportArchive: (file: File) => void;
  onExportArchive: () => void;
}

export function ProjectsSheet({
  open,
  t,
  projects,
  activeId,
  busy,
  error,
  onClose,
  onOpenProject,
  onCreateProject,
  onDeleteProject,
  onImportArchive,
  onExportArchive,
}: Props) {
  const [name, setName] = useState('');
  const [template, setTemplate] = useState<TemplateId>('starter');
  const importRef = useRef<HTMLInputElement>(null);
  if (!open) return null;
  const submit = () => {
    const trimmed = name.trim() || 'Untitled Project';
    onCreateProject(trimmed, template);
    setName('');
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={t('projects')}>
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-cyan-400/25 bg-[#071026] shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 pb-3 pt-4">
          <div className="flex items-center gap-2">
            <FolderOpen size={18} className="text-cyan-300" />
            <h2 className="text-base font-bold tracking-wide text-white">{t('projects')}</h2>
          </div>
          <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-300" aria-label={t('close')}>
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          {/* New project */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">{t('newProject')}</div>
            <div className="flex gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submit();
                }}
                placeholder={t('projectName')}
                enterKeyHint="done"
                disabled={busy}
                className="h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/60 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button onClick={submit} disabled={busy} className="flex h-11 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-sm font-bold text-slate-950 active:scale-95 disabled:opacity-50">
                <Plus size={16} /> {t('create')}
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {TEMPLATES.map((tp) => (
                <button
                  key={tp.id}
                  onClick={() => setTemplate(tp.id)}
                  className={`h-9 rounded-lg border px-3 text-xs font-semibold ${template === tp.id ? 'border-cyan-300 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-slate-300'}`}
                >
                  {t(tp.nameKey)}
                </button>
              ))}
            </div>
          </section>

          {error && <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</div>}

          {/* Projects */}
          <section>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">{t('projects')}</div>
            {projects.length === 0 && <p className="text-xs text-slate-400">{t('noProjects')}</p>}
            <ul className="space-y-2">
              {[...projects]
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .map((p) => {
                  const isActive = p.projectId === activeId;
                  return (
                    <li key={p.projectId} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 ${isActive ? 'border-cyan-400/50 bg-cyan-400/10' : 'border-white/10 bg-white/[0.02]'}`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-white">{p.name}</span>
                          {isActive && <span className="rounded-full border border-cyan-300/40 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-200">{t('active')}</span>}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {new Date(p.updatedAt).toLocaleString()} · {t(p.quality)}
                        </div>
                      </div>
                      <button
                        onClick={() => onOpenProject(p)}
                        disabled={busy}
                        className="h-10 rounded-lg border border-cyan-300/40 px-3 text-xs font-bold text-cyan-100 active:scale-95 disabled:opacity-50"
                      >
                        {t('open')}
                      </button>
                      <button
                        onClick={() => onDeleteProject(p)}
                        aria-label={`${t('delete')} ${p.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:border-rose-400/50 hover:text-rose-300"
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>

          {/* Archive import/export */}
          <section className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
            <input
              ref={importRef}
              type="file"
              accept=".nexora,.zip,application/zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportArchive(f);
                e.target.value = '';
              }}
            />
            <button onClick={() => importRef.current?.click()} disabled={busy} className="flex h-11 items-center gap-2 rounded-xl border border-white/15 px-3.5 text-xs font-semibold text-slate-200 active:scale-95 disabled:opacity-50">
              <Upload size={15} /> {t('importArchive')}
            </button>
            <button onClick={onExportArchive} disabled={busy || !activeId} className="flex h-11 items-center gap-2 rounded-xl border border-white/15 px-3.5 text-xs font-semibold text-slate-200 active:scale-95 disabled:opacity-40">
              <Download size={15} /> {t('exportArchive')}
            </button>
            <span className="flex items-center gap-1 text-[11px] text-slate-500">
              <Archive size={12} /> .nexora = project.json + assets (zip)
            </span>
          </section>
        </div>
      </div>
    </div>
  );
}
