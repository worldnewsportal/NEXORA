import { Log } from '../core/logger';

export type RendererBackend = 'webgl2' | 'webgpu' | 'none';

export interface RendererCapabilities {
  webgl2: boolean;
  webgpu: boolean;
  /** Which backend the adapter actually initialized ('none' when nothing could be created). */
  active: RendererBackend;
  maxTextureSize: number | null;
  /** GPU/adapter description from the platform probe, when available. */
  gpuDescription: string | null;
}

export interface RenderContext {
  canvas: HTMLCanvasElement;
  /** Preferred pixel ratio cap; the adapter may clamp further on mobile. */
  pixelRatio: number;
}

/**
 * Stable renderer adapter interface. WebGL 2 is the baseline backend;
 * WebGPU is optional and capability-detected — never required.
 */
export interface IRendererAdapter {
  readonly backend: RendererBackend;
  readonly capabilities: RendererCapabilities;
  init(context: RenderContext): Promise<void>;
  /** Render one frame. `delta` is the clamped frame delta in seconds. */
  render(delta: number): void;
  resize(width: number, height: number): void;
  /** Called when the engine pauses (e.g. visibility loss). */
  pause(): void;
  resume(): void;
  /** Deterministically release GPU resources. */
  dispose(): void;
}

export interface RendererStatus {
  backend: RendererBackend;
  capabilities: RendererCapabilities;
  /** Set when init fell back or failed, for honest reporting in editor UI. */
  fallbackReason?: string;
}

export async function detectCapabilities(canvas: HTMLCanvasElement): Promise<Omit<RendererCapabilities, 'active'>> {
  const webgl2 = !!canvas.getContext('webgl2');
  const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  let maxTextureSize: number | null = null;
  if (webgl2) {
    const gl = canvas.getContext('webgl2')!;
    maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  }
  let gpuDescription: string | null = null;
  if (webgpu) {
    try {
      const adapter = await (navigator as unknown as { gpu: { requestAdapter(): Promise<{ info?: { vendor?: string; architecture?: string } } | null> } }).gpu.requestAdapter();
      if (adapter) {
        const info = adapter.info;
        gpuDescription = info ? [info.vendor, info.architecture].filter(Boolean).join(' ') : 'WebGPU adapter available';
      }
    } catch {
      gpuDescription = null;
    }
  }
  return { webgl2, webgpu, maxTextureSize, gpuDescription };
}

export async function createRendererAdapter(
  preference: 'auto' | 'webgl2' | 'webgpu',
  canvas: HTMLCanvasElement,
): Promise<RendererStatus> {
  const log = Log.scoped('renderer');
  const caps = await detectCapabilities(canvas);
  if (preference === 'webgpu' && !caps.webgpu) {
    throw new Error('WebGPU requested but not available');
  }
  if (preference !== 'webgl2' && caps.webgpu) {
    // Optional WebGPU adapter — implemented in later phases; capability is
    // detected and reported, but the engine baseline stays WebGL 2 until the
    // WebGPU renderer backend is built and validated.
    log.info('WebGPU detected; WebGPU backend adapter is planned but not yet implemented — using WebGL 2');
  }
  if (!caps.webgl2) {
    return {
      backend: 'none',
      capabilities: { ...caps, active: 'none' },
      fallbackReason: 'WebGL 2 is not available in this environment',
    };
  }
  await import('./webglAdapter');
  return { backend: 'webgl2', capabilities: { ...caps, active: 'webgl2' }, fallbackReason: undefined };
}
