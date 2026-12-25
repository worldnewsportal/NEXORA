import { BookOpen } from 'lucide-react';
import { SCRIPT_LIBRARY } from '@/samples/scripts';
import type { Translator } from './types';

export function ScriptsPanel({ t }: { t: Translator }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1.5 border-b border-white/5 px-3 py-2 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
        <BookOpen size={13} /> {t('scriptsTitle')}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <p className="text-xs leading-relaxed text-slate-400">{t('scriptsNote')}</p>
        {SCRIPT_LIBRARY.map((script) => (
          <details key={script.name} className="group rounded-xl border border-white/10 bg-white/[0.02] open:border-cyan-400/30">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5">
              <div>
                <div className="font-mono text-xs font-bold text-cyan-200">{script.name}.ts</div>
                <div className="mt-0.5 text-[11px] text-slate-400">{script.description}</div>
              </div>
              <span className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-400 group-open:border-cyan-300/40 group-open:text-cyan-200">TS</span>
            </summary>
            <pre className="max-h-72 overflow-auto border-t border-white/10 bg-slate-950/70 p-3 font-mono text-[10px] leading-relaxed text-slate-300">{script.source}</pre>
          </details>
        ))}
        <div className="rounded-xl border border-dashed border-white/10 p-3 text-[11px] leading-relaxed text-slate-500">
          Secure scripting model: scripts are authored in TypeScript, compiled with the app bundle, and receive a narrow{' '}
          <code className="text-cyan-300">ScriptContext</code> (entity handle, input, physics raycast, audio, UI events). Downloaded projects
          never inject executable code. See docs/security/SCRIPT_SECURITY_MODEL.md.
        </div>
      </div>
    </div>
  );
}
