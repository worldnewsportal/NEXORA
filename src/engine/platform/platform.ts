/**
 * Platform abstraction (Phase 2/8). Detects capabilities at runtime instead of
 * trusting user-agent strings. Web is the only adapter shipped/verified today;
 * Android/iOS shells use the same web adapter inside Capacitor once packaged.
 */
export type PlatformKind = 'web' | 'android-shell' | 'ios-shell' | 'unknown';

export interface PlatformCapabilities {
  kind: PlatformKind;
  webgl2: boolean;
  webgpu: boolean;
  touch: boolean;
  pointerCoarse: boolean;
  deviceMemoryGB: number | null;
  hardwareConcurrency: number | null;
  devicePixelRatio: number;
  safeAreaInsetBottom: number;
  prefersReducedMotion: boolean;
}

export interface PlatformAdapter {
  readonly name: string;
  capabilities(): PlatformCapabilities;
  /** Register lifecycle hooks; returns disposer. */
  onVisibilityChange(handler: (hidden: boolean) => void): () => void;
  onOrientationChange(handler: () => void): () => void;
  storageEstimate(): Promise<{ usedBytes: number | null; quotaBytes: number | null }>;
}

function probeWebGL2(): boolean {
  try {
    if (typeof document === 'undefined') return false;
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    return !!gl;
  } catch {
    return false;
  }
}

export function detectPlatform(): PlatformCapabilities {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const touch = typeof window !== 'undefined' && ('ontouchstart' in window || (nav?.maxTouchPoints ?? 0) > 0);
  const pointerCoarse =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const ua = nav?.userAgent ?? '';
  let kind: PlatformKind = 'web';
  // Capacitor marks its WebView with a bridge object; native shells are labelled
  // for reporting only — the engine behaves identically behind the adapter.
  const cap = (globalThis as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  const capPlatform = cap?.getPlatform?.();
  if (capPlatform === 'android') kind = 'android-shell';
  else if (capPlatform === 'ios') kind = 'ios-shell';
  else if (/Android/i.test(ua) && /; wv\)/.test(ua)) kind = 'android-shell';
  const safeAreaInsetBottom =
    typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && document?.documentElement
      ? parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom') || '0') || 0
      : 0;
  return {
    kind,
    webgl2: probeWebGL2(),
    webgpu: typeof navigator !== 'undefined' && 'gpu' in navigator,
    touch,
    pointerCoarse,
    deviceMemoryGB: nav?.deviceMemory ?? null,
    hardwareConcurrency: nav?.hardwareConcurrency ?? null,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    safeAreaInsetBottom,
    prefersReducedMotion:
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false,
  };
}

export function createWebPlatformAdapter(): PlatformAdapter {
  return {
    name: 'web',
    capabilities: detectPlatform,
    onVisibilityChange(handler) {
      if (typeof document === 'undefined') return () => {};
      const fn = () => handler(document.hidden);
      document.addEventListener('visibilitychange', fn);
      return () => document.removeEventListener('visibilitychange', fn);
    },
    onOrientationChange(handler) {
      if (typeof window === 'undefined') return () => {};
      window.addEventListener('orientationchange', handler);
      window.addEventListener('resize', handler);
      return () => {
        window.removeEventListener('orientationchange', handler);
        window.removeEventListener('resize', handler);
      };
    },
    async storageEstimate() {
      try {
        if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          return { usedBytes: est.usage ?? null, quotaBytes: est.quota ?? null };
        }
      } catch {
        /* ignore */
      }
      return { usedBytes: null, quotaBytes: null };
    },
  };
}
