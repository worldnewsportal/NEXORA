import { Download, Eraser, FileJson, Terminal } from 'lucide-react';
import type { LogEntry, RendererStatus } from '@/engine';
import type { ViewportStats } from './viewport';
import type { Translator } from './types';

interface Props {
  t: Translator;
  logs: LogEntry[];
  rendererInfo: RendererStatus | null;
  engineState: string;
  stats: ViewportStats | null;
  onClear: () => void;
  onExportReport: () => void;
  onExportArchive: () => void;
}

const LEVEL_STYLES: Record<string, string> = {
  debug: 'text-slate-500',
  info: 'text-cyan-300',
  warn: 'text-amber-300',
  error: 'text-rose-300',
};

export function ConsolePanel({ t, logs, rendererInfo, engineState, stats, onClear, onExportReport, onExportArchive }: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
          <Terminal size={13} /> {t('console')}
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={onExportArchive} className="flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2 text-[10px] font-semibold text-slate-300 active:scale-95" aria-label={t('exportArchive')}>
            <Download size={12} /> .nexora
          </button>
          <button onClick={onExportReport} className="flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2 text-[10px] font-semibold text-slate-300 active:scale-95" aria-label="Export benchmark report">
            <FileJson size={12} /> report
          </button>
          <button onClick={onClear} className="flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2 text-[10px] font-semibold text-slate-300 active:scale-95" aria-label={t('clearLogs')}>
            <Eraser size={12} /> {t('clearLogs')}
          </button>
        </div>
      </div>

      {/* Diagnostics summary */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-white/5 px-3 py-2 font-mono text-[10px] leading-relaxed text-slate-400 sm:grid-cols-3">
        <div>
          <span className="text-slate-500">{t('renderer')}: </span>
          <span className="text-cyan-200">{rendererInfo?.backend?.toUpperCase() ?? '—'}</span>
        </div>
        <div>
          <span className="text-slate-500">WebGL2: </span>
          <span className={rendererInfo?.capabilities.webgl2 ? 'text-emerald-300' : 'text-rose-300'}>{rendererInfo?.capabilities.webgl2 ? 'yes' : 'no'}</span>
        </div>
        <div>
          <span className="text-slate-500">WebGPU: </span>
          <span className={rendererInfo?.capabilities.webgpu ? 'text-amber-300' : 'text-slate-500'}>
            {rendererInfo?.capabilities.webgpu ? t('webgpuDetected') : t('notSupported')}
          </span>
        </div>
        <div>
          <span className="text-slate-500">engine: </span>
          <span className="text-slate-200">{engineState}</span>
        </div>
        <div>
          <span className="text-slate-500">tex max: </span>
          <span className="text-slate-200">{rendererInfo?.capabilities.maxTextureSize ?? '—'}</span>
        </div>
        <div>
          <span className="text-slate-500">gpu: </span>
          <span className="truncate text-slate-200">{rendererInfo?.capabilities.gpuDescription ?? '—'}</span>
        </div>
        {stats && (
          <>
            <div>
              <span className="text-slate-500">{t('fps')}: </span>
              <span className="text-emerald-300">{stats.fps}</span>
            </div>
            <div>
              <span className="text-slate-500">{t('frameMs')}: </span>
              <span className="text-slate-200">{stats.frameMs} (p95 {stats.p95FrameMs})</span>
            </div>
            <div>
              <span className="text-slate-500">{t('drawCalls')}: </span>
              <span className="text-slate-200">
                {stats.drawCalls} · {stats.triangles} tris
              </span>
            </div>
            <div>
              <span className="text-slate-500">{t('geometries')}: </span>
              <span className="text-slate-200">{stats.geometries}</span>
            </div>
            <div>
              <span className="text-slate-500">{t('textures')}: </span>
              <span className="text-slate-200">{stats.textures}</span>
            </div>
            <div>
              <span className="text-slate-500">{t('pixelRatio')}: </span>
              <span className="text-slate-200">
                {stats.pixelRatio} (adaptive {stats.adaptiveScale})
              </span>
            </div>
          </>
        )}
      </div>

      {/* Log rows */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed">
        {logs.length === 0 && <div className="text-slate-500">— {t('logs')} —</div>}
        {logs.length === 0 && (
          <div className="mt-2 font-sans text-xs text-slate-500">
            {t('engine')} {engineState}. {t('physicsTarget')}
          </div>
        )}
        {[...logs].reverse().map((entry, i) => (
          <div key={`${entry.time}-${i}`} className="flex gap-2 border-b border-white/[0.03] py-0.5">
            <span className="shrink-0 text-slate-600">{new Date(entry.time).toLocaleTimeString([], { hour12: false })}</span>
            <span className={`shrink-0 font-semibold uppercase ${LEVEL_STYLES[entry.level] ?? 'text-slate-300'}`}>{entry.level}</span>
            <span className="shrink-0 text-violet-300/80">{entry.scope}</span>
            <span className="min-w-0 break-words text-slate-300">
              {entry.message}
              {entry.data && Object.keys(entry.data).length > 0 ? <span className="text-slate-500"> {safeJson(entry.data)}</span> : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function safeJson(data: Record<string, unknown>): string {
  try {
    const s = JSON.stringify(data);
    return s.length > 120 ? `${s.slice(0, 120)}…` : s;
  } catch {
    return '';
  }
}
