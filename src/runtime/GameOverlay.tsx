import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ChevronLeft, Gauge, Heart, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import type { PlayHud, PlaySession } from './PlaySession';
import type { Lang } from '@/editor/i18n';
import { translate } from '@/editor/i18n';
import type { QualityTier } from '@/engine';

interface Props {
  session: PlaySession;
  lang: Lang;
  leftHanded: boolean;
  initialProfiler: boolean;
  quality: QualityTier;
  onQualityChange: (tier: QualityTier) => void;
  onExit: () => void;
}

const QUALITY: QualityTier[] = ['low', 'balanced', 'high'];

export function GameOverlay({ session, lang, leftHanded, initialProfiler, quality, onQualityChange, onExit }: Props) {
  const t = useCallback((key: string) => translate(lang, key), [lang]);
  const [hud, setHud] = useState<PlayHud>(() => session.getHud());
  const [showProfiler, setShowProfiler] = useState(initialProfiler);
  const [muted, setMuted] = useState(false);
  const [stick, setStick] = useState({ x: 0, y: 0, active: false });
  const stickRef = useRef<HTMLDivElement>(null);
  const stickId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const id = window.setInterval(() => setHud(session.getHud()), 120);
    return () => window.clearInterval(id);
  }, [session]);

  // Pause automatically when the page loses visibility.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && session.status === 'running') session.pause();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [session]);

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    let dx = (clientX - cx) / radius;
    let dy = (clientY - cy) / radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    session.input.setVirtualAxis(dx, dy);
    setStick({ x: dx, y: dy, active: true });
  };

  const releaseStick = () => {
    stickId.current = null;
    session.input.setVirtualAxis(0, 0);
    setStick({ x: 0, y: 0, active: false });
  };

  const onRootPointerDown = (e: React.PointerEvent) => {
    if (lookId.current !== null) return;
    lookId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onRootPointerMove = (e: React.PointerEvent) => {
    if (lookId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    session.addCameraOrbit(dx, dy);
  };
  const onRootPointerUp = (e: React.PointerEvent) => {
    if (lookId.current === e.pointerId) lookId.current = null;
  };

  const togglePause = () => {
    session.unlockAudio();
    if (session.status === 'running') session.pause();
    else if (session.status === 'paused') session.resume();
  };

  const status = hud.status;
  const m = hud.metrics;
  const healthPct = Math.max(0, Math.min(100, hud.health));
  const overlayPaused = status === 'paused';
  const ended = status === 'gameover' || status === 'victory';

  return (
    <div
      className="absolute inset-0 z-30 select-none overflow-hidden"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      onPointerDown={onRootPointerDown}
      onPointerMove={onRootPointerMove}
      onPointerUp={onRootPointerUp}
      onPointerCancel={onRootPointerUp}
      aria-label="Play mode viewport"
    >
      {/* Top HUD */}
      {status !== 'loading' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex flex-col gap-1.5">
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onClick={togglePause}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/40 bg-slate-950/75 text-cyan-200 backdrop-blur active:scale-95"
                aria-label={status === 'running' ? t('pause') : t('resume')}
              >
                {status === 'running' ? <Pause size={20} /> : <Play size={20} />}
              </button>
              <button
                onClick={onExit}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/75 px-3 text-xs font-semibold text-slate-200 backdrop-blur active:scale-95"
                aria-label={t('exitToEditor')}
              >
                <X size={16} /> {t('stop')}
              </button>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/65 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-200 backdrop-blur">
              {t('score')}: <span className="text-amber-300">{hud.score}</span> / {hud.coinsTotal}
              <span className="mx-2 text-slate-500">•</span>
              <span className={hud.sentryState === 'chase' ? 'text-rose-300' : hud.sentryState === 'search' ? 'text-amber-300' : 'text-emerald-300'}>
                SENTRY: {hud.sentryState.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="rounded-xl border border-white/10 bg-slate-950/65 px-3 py-2 backdrop-blur">
              <div className="mb-1 flex items-center justify-between gap-4 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                <span className="flex items-center gap-1">
                  <Heart size={11} className="text-rose-400" /> {t('health')}
                </span>
                <span>{hud.health}</span>
              </div>
              <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800 sm:w-36">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{ width: `${healthPct}%`, background: healthPct > 50 ? 'linear-gradient(90deg,#22d3ee,#34d399)' : healthPct > 25 ? '#facc15' : '#fb7185' }}
                />
              </div>
            </div>
            <button
              onClick={() => setShowProfiler((v) => !v)}
              onPointerDown={(e) => e.stopPropagation()}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur active:scale-95 ${showProfiler ? 'border-cyan-300/70 bg-cyan-400/20 text-cyan-100' : 'border-white/15 bg-slate-950/70 text-slate-300'}`}
              aria-label={t('showProfiler')}
              aria-pressed={showProfiler}
            >
              <Activity size={18} />
            </button>
            <button
              onClick={() => {
                session.unlockAudio();
                const next = !muted;
                setMuted(next);
                session.audioSystem.setMuted(next);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/70 text-slate-300 backdrop-blur active:scale-95"
              aria-label="Mute audio"
              aria-pressed={muted}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>
        </div>
      )}

      {/* Mobile touch controls */}
      {status === 'running' && (
        <>
          <div
            ref={stickRef}
            className={`absolute bottom-6 z-20 h-36 w-36 touch-none rounded-full border border-cyan-300/30 bg-slate-950/40 backdrop-blur-sm ${leftHanded ? 'right-5' : 'left-5'}`}
            style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              stickId.current = e.pointerId;
              (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
              updateStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (stickId.current !== e.pointerId) return;
              e.stopPropagation();
              updateStick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (stickId.current === e.pointerId) {
                e.stopPropagation();
                releaseStick();
              }
            }}
            onPointerCancel={releaseStick}
            role="application"
            aria-label="Virtual joystick"
          >
            <div className="absolute inset-0 flex items-center justify-center text-[9px] font-semibold uppercase tracking-widest text-cyan-200/50">
              {!stick.active && 'MOVE'}
            </div>
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full border border-cyan-200/70 bg-cyan-400/35 shadow-[0_0_24px_rgba(34,211,238,0.45)]"
              style={{ transform: `translate(calc(-50% + ${stick.x * 44}px), calc(-50% + ${stick.y * 44}px))` }}
            />
          </div>
          <div
            className={`absolute bottom-6 z-20 flex flex-col items-end gap-3 ${leftHanded ? 'left-5 items-start' : 'right-5'}`}
            style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          >
            <button
              className="h-16 w-16 touch-none rounded-full border-2 border-amber-300/70 bg-amber-400/20 text-xs font-bold uppercase tracking-wide text-amber-100 shadow-[0_0_20px_rgba(250,204,21,0.35)] backdrop-blur active:scale-95 active:bg-amber-400/40"
              onPointerDown={(e) => {
                e.stopPropagation();
                session.unlockAudio();
                session.input.pressVirtual('jump');
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                session.input.releaseVirtual('jump');
              }}
              onPointerCancel={() => session.input.releaseVirtual('jump')}
              aria-label="Jump"
            >
              JUMP
            </button>
            <button
              className="h-12 w-12 touch-none rounded-full border border-violet-300/60 bg-violet-500/25 text-[10px] font-bold uppercase text-violet-100 backdrop-blur active:scale-95 active:bg-violet-500/45"
              onPointerDown={(e) => {
                e.stopPropagation();
                session.input.pressVirtual('sprint');
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                session.input.releaseVirtual('sprint');
              }}
              onPointerCancel={() => session.input.releaseVirtual('sprint')}
              aria-label="Sprint"
            >
              RUN
            </button>
          </div>
        </>
      )}

      {/* Profiler overlay */}
      {showProfiler && status !== 'loading' && (
        <div className="pointer-events-none absolute right-3 top-32 z-10 w-52 rounded-xl border border-cyan-400/25 bg-slate-950/80 p-2.5 font-mono text-[10px] leading-relaxed text-cyan-100/90 backdrop-blur sm:top-24">
          <div className="mb-1 flex items-center gap-1.5 font-sans text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            <Gauge size={12} /> PROFILER
          </div>
          <Row k={t('fps')} v={String(m.fps)} />
          <Row k={t('frameMs')} v={`${m.frameMs} (p95 ${m.p95FrameMs})`} />
          <Row k={t('physicsStep')} v={`${m.physicsMs} ms`} />
          <Row k={t('scriptTime')} v={`${m.scriptUpdateMs} ms`} />
          <Row k={t('drawCalls')} v={String(m.drawCalls)} />
          <Row k={t('triangles')} v={m.triangles.toLocaleString()} />
          <Row k={t('geometries')} v={String(m.geometries)} />
          <Row k={t('textures')} v={String(m.textures)} />
          <Row k={t('pixelRatio')} v={String(m.pixelRatio)} />
          <Row k={t('memory')} v={m.jsHeapMB !== null ? `${m.jsHeapMB} MB` : t('unavailable')} />
          <div className="mt-1 border-t border-white/10 pt-1 text-[9px] uppercase tracking-wider text-slate-400">
            {m.quality} · {m.fps >= 30 ? '30+ target' : 'below 30 target'}
          </div>
        </div>
      )}

      {/* Loading / paused / end overlays */}
      {status === 'loading' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur">
          <div className="flex flex-col items-center gap-3 text-sm text-cyan-200">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-300/30 border-t-cyan-300" />
            {t('loadingPlay')}
          </div>
        </div>
      )}

      {status !== 'loading' && !ended && (overlayPaused || status === 'running') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          {overlayPaused && (
            <div className="pointer-events-auto flex flex-col items-center gap-4 rounded-2xl border border-cyan-400/30 bg-slate-950/85 px-6 py-5 text-center shadow-2xl backdrop-blur">
              <div className="font-mono text-[11px] uppercase tracking-[0.3em] text-cyan-300">PAUSED</div>
              <div className="flex gap-2">
                <button
                  onClick={() => session.resume()}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="flex h-12 items-center gap-2 rounded-xl bg-cyan-400 px-5 text-sm font-bold text-slate-950 active:scale-95"
                >
                  <Play size={18} /> {t('resume')}
                </button>
                <button
                  onClick={() => void session.restart()}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="flex h-12 items-center gap-2 rounded-xl border border-white/20 px-4 text-sm font-semibold text-slate-100 active:scale-95"
                >
                  <RotateCcw size={16} /> {t('restart')}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {QUALITY.map((q) => (
                  <button
                    key={q}
                    onClick={() => {
                      onQualityChange(q);
                      session.setQuality(q);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`h-10 rounded-lg border px-3 text-xs font-semibold ${quality === q ? 'border-cyan-300 bg-cyan-400/20 text-cyan-100' : 'border-white/15 text-slate-300'}`}
                  >
                    {t(q)}
                  </button>
                ))}
              </div>
              <button
                onClick={onExit}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 underline-offset-4 hover:underline"
              >
                <ChevronLeft size={14} /> {t('exitToEditor')}
              </button>
            </div>
          )}
        </div>
      )}

      {ended && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur">
          <div className="w-full max-w-sm rounded-3xl border border-cyan-400/30 bg-slate-950/90 p-6 text-center shadow-2xl">
            <div className={`mb-2 font-mono text-[11px] uppercase tracking-[0.32em] ${status === 'victory' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {status === 'victory' ? 'ARENA CLEARED' : 'SYSTEM DOWN'}
            </div>
            <h2 className="mb-1 text-2xl font-bold text-white">{status === 'victory' ? t('victory') : t('gameOver')}</h2>
            <p className="mb-4 text-sm text-slate-400">
              {t('score')}: <span className="font-mono text-amber-300">{hud.score}</span> / {hud.coinsTotal} · {t('health')}: {hud.health}
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => void session.restart()}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-cyan-400 text-sm font-bold text-slate-950 active:scale-95"
              >
                <RotateCcw size={17} /> {t('playAgain')}
              </button>
              <button
                onClick={onExit}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 text-sm font-semibold text-slate-200 active:scale-95"
              >
                <ChevronLeft size={16} /> {t('exitToEditor')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-400">{k}</span>
      <span className="text-cyan-100">{v}</span>
    </div>
  );
}
