/** Validated engine configuration with sensible defaults. */
export interface EngineConfig {
  /** Backend preference. 'auto' picks WebGPU when detected, else WebGL 2. */
  renderer: 'auto' | 'webgl2' | 'webgpu';
  /** Maximum simulated frame delta in seconds (clamps background/tab stalls). */
  maxDelta: number;
  /** Fixed simulation step in seconds. */
  fixedStep: number;
  /** Pause simulation when document becomes hidden. */
  pauseOnHidden: boolean;
  /** Canvas element to render into. */
  canvas?: HTMLCanvasElement;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const CONFIG_RANGES: Record<string, { min: number; max: number }> = {
  maxDelta: { min: 0.01, max: 1 },
  fixedStep: { min: 0.001, max: 0.1 },
};

export function validateConfig(input: unknown): ValidationResult {
  const errors: string[] = [];
  const cfg = (input ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(CONFIG_RANGES)) {
    const value = cfg[key];
    const { min, max } = CONFIG_RANGES[key];
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)) {
      errors.push(`config.${key} must be a finite number in [${min}, ${max}]`);
    }
  }
  if (cfg.renderer !== undefined && !['auto', 'webgl2', 'webgpu'].includes(cfg.renderer as string)) {
    errors.push("config.renderer must be one of 'auto' | 'webgl2' | 'webgpu'");
  }
  if (cfg.pauseOnHidden !== undefined && typeof cfg.pauseOnHidden !== 'boolean') {
    errors.push('config.pauseOnHidden must be a boolean');
  }
  if (cfg.canvas !== undefined && !(cfg.canvas instanceof HTMLCanvasElement)) {
    errors.push('config.canvas must be an HTMLCanvasElement');
  }
  if (cfg.logLevel !== undefined && !['debug', 'info', 'warn', 'error'].includes(cfg.logLevel as string)) {
    errors.push("config.logLevel must be one of 'debug' | 'info' | 'warn' | 'error'");
  }
  return { valid: errors.length === 0, errors };
}

export function resolveConfig(input?: Partial<EngineConfig>): EngineConfig {
  const defaults: EngineConfig = {
    renderer: 'auto',
    maxDelta: 0.25,
    fixedStep: 1 / 60,
    pauseOnHidden: true,
    logLevel: 'info',
  };
  return { ...defaults, ...input };
}

export type { EngineConfig as EngineConfigValidation };
