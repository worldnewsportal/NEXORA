export type QualityTier = 'low' | 'balanced' | 'high' | 'experimental';

export const QUALITY_TIERS: readonly QualityTier[] = ['low', 'balanced', 'high', 'experimental'];

export interface TierSettings {
  /** Render scale applied to device pixel ratio (1 = full resolution). */
  pixelRatioScale: number;
  /** Absolute cap on renderer pixel ratio. */
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  shadowDistance: number;
  antialias: boolean;
  /** Adaptive resolution lowers/raises pixel ratio after measuring frame time. */
  adaptiveResolution: boolean;
  /** Opt-in post-processing (bloom/outline) — off by default for mobile budgets. */
  postProcessing: boolean;
  /** Atmospheric fog toggle. */
  fog: boolean;
  /** Maximum particles simulated in the benchmark/demo scene. */
  maxParticles: number;
  /** Distance multiplier for LOD culling (1 = base distance). */
  lodDistance: number;
  maxDrawCalls: number;
  maxTriangles: number;
}

/** Tier hypotheses, revised only through measured benchmarks (docs/performance). */
export const TIER_SETTINGS: Record<QualityTier, TierSettings> = {
  low: {
    pixelRatioScale: 0.65,
    maxPixelRatio: 1,
    shadows: false,
    shadowMapSize: 512,
    shadowDistance: 14,
    antialias: false,
    adaptiveResolution: true,
    postProcessing: false,
    fog: false,
    maxParticles: 120,
    lodDistance: 0.7,
    maxDrawCalls: 60,
    maxTriangles: 150_000,
  },
  balanced: {
    pixelRatioScale: 0.85,
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    shadowDistance: 20,
    antialias: true,
    adaptiveResolution: true,
    postProcessing: false,
    fog: true,
    maxParticles: 300,
    lodDistance: 1,
    maxDrawCalls: 150,
    maxTriangles: 500_000,
  },
  high: {
    pixelRatioScale: 1,
    maxPixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    shadowDistance: 30,
    antialias: true,
    adaptiveResolution: false,
    postProcessing: false,
    fog: true,
    maxParticles: 600,
    lodDistance: 1.3,
    maxDrawCalls: 250,
    maxTriangles: 1_000_000,
  },
  experimental: {
    pixelRatioScale: 1,
    maxPixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    shadowDistance: 40,
    antialias: true,
    adaptiveResolution: false,
    postProcessing: true,
    fog: true,
    maxParticles: 1200,
    lodDistance: 1.5,
    maxDrawCalls: 400,
    maxTriangles: 2_000_000,
  },
};

export interface PartialTierOverrides {
  pixelRatioScale?: number;
  shadows?: boolean;
  adaptiveResolution?: boolean;
  postProcessing?: boolean;
  fog?: boolean;
}

export function resolveTierSettings(tier: QualityTier, overrides?: PartialTierOverrides): TierSettings {
  return { ...TIER_SETTINGS[tier], ...(overrides ?? {}) };
}

export function tierForDevice(maxTextureSize: number | null, webgpu: boolean, deviceMemoryGB: number | null): QualityTier {
  if (maxTextureSize !== null && maxTextureSize < 4096) return 'low';
  if (deviceMemoryGB !== null && deviceMemoryGB <= 4) return 'low';
  if (webgpu && (deviceMemoryGB === null || deviceMemoryGB >= 8)) return 'high';
  return 'balanced';
}
