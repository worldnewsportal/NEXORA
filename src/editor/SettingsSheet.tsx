import { Settings2, X } from 'lucide-react';
import { LANGUAGES, type Lang } from './i18n';
import { QUALITY_CHOICES, type EditorSettings, type Translator } from './types';
import type { QualityTier } from '@/engine';

interface Props {
  open: boolean;
  t: Translator;
  settings: EditorSettings;
  recommended: QualityTier;
  onChange: (patch: Partial<EditorSettings>) => void;
  onClose: () => void;
}

export function SettingsSheet({ open, t, settings, recommended, onChange, onClose }: Props) {
  if (!open) return null;
  const activeQuality = settings.quality ?? recommended;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={t('settings')}>
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-t-3xl border border-cyan-400/25 bg-[#071026] shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings2 size={18} className="text-cyan-300" />
            <h2 className="text-base font-bold text-white">{t('settings')}</h2>
          </div>
          <button onClick={onClose} aria-label={t('close')} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-300">
            <X size={18} />
          </button>
        </div>
        <div className="max-h-[75dvh] space-y-5 overflow-y-auto p-5" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          <section>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">{t('language')}</div>
            <div className="flex gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => onChange({ lang: l.code as Lang })}
                  className={`h-11 flex-1 rounded-xl border text-sm font-semibold ${settings.lang === l.code ? 'border-cyan-300 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-slate-300'}`}
                  aria-pressed={settings.lang === l.code}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-cyan-300">{t('quality')}</span>
              <span className="text-[10px] text-slate-400">
                {t('deviceRecommended')}: <span className="text-cyan-200">{t(recommended)}</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {QUALITY_CHOICES.map((q) => (
                <button
                  key={q}
                  onClick={() => onChange({ quality: q })}
                  className={`h-11 rounded-xl border text-sm font-semibold ${activeQuality === q ? 'border-cyan-300 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-slate-300'}`}
                  aria-pressed={activeQuality === q}
                >
                  {t(q)}
                  {recommended === q && <span className="ms-1 text-[10px] text-cyan-300">★</span>}
                </button>
              ))}
            </div>
            <button
              onClick={() => onChange({ quality: null })}
              className="mt-2 h-10 w-full rounded-xl border border-white/10 text-xs font-semibold text-slate-300 disabled:opacity-40"
              disabled={settings.quality === null}
            >
              {t('resetRecommended')}
            </button>
          </section>

          <section className="space-y-2">
            <ToggleRow label={t('touchLayout')} checked={settings.leftHanded} onChange={(v) => onChange({ leftHanded: v })} />
            <ToggleRow label={t('showProfiler')} checked={settings.showProfiler} onChange={(v) => onChange({ showProfiler: v })} />
          </section>

          <p className="border-t border-white/10 pt-3 text-[11px] leading-relaxed text-slate-500">
            NEXORA Studio 0.10.0 · engine format v1 · offline-first (localStorage + IndexedDB). No account, no telemetry.
          </p>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className="flex h-12 w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3.5 text-sm text-slate-200"
    >
      <span>{label}</span>
      <span className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-cyan-400' : 'bg-slate-700'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'start-[22px]' : 'start-0.5'}`} />
      </span>
    </button>
  );
}
