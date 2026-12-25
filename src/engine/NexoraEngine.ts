import { Engine, type EngineConfig, type EngineHooks, type EngineState } from './core/engine';
import type { EngineEvents } from './core/state';
import { createRendererAdapter, type RendererStatus } from './render/rendererAdapter';
import { Scene } from './scene/scene';
import { createSceneData } from './scene/sceneData';
import { validateProjectBundle, type ProjectBundle } from './project/projectFormat';
import { checkCompatibility } from './project/projectMigrate';
import { ProjectStore, type ProjectIndexEntry } from './project/projectStore';
import { PROJECT_FORMAT_VERSION } from './project/projectFormat';
import { Log, type LogEntry } from './core/logger';

/**
 * NEXORA public engine API (Phase 2 scope).
 *
 * Documented entry points:
 *   const engine = await NexoraEngine.create({...});
 *   await engine.loadProject(projectId);
 *   engine.start(); engine.pause(); engine.resume(); engine.dispose();
 *   const scene = engine.createScene('Level 1');
 */
export class NexoraEngine {
  private constructor(
    private readonly engine: Engine,
    private readonly store: ProjectStore,
    private rendererStatus: RendererStatus | null,
  ) {}

  static async create(options?: {
    config?: Partial<EngineConfig>;
    hooks?: EngineHooks;
    canvas?: HTMLCanvasElement;
    storage?: ProjectStore['storage'];
  }): Promise<NexoraEngine> {
    const canvas = options?.canvas ?? document.createElement('canvas');
    const status = await createRendererAdapter(options?.config?.renderer ?? 'auto', canvas);
    if (status.backend === 'none') {
      throw new Error(status.fallbackReason ?? 'No compatible renderer backend');
    }
    const adapter = (await import('./render/webglAdapter')).WebGLRendererAdapter;
    const renderer = new adapter();
    await renderer.init({ canvas, pixelRatio: Math.min(window.devicePixelRatio, 2) });
    const engine = Engine.create(options?.config, options?.hooks);
    engine.services.register('renderer', () => renderer, (r) => r.dispose());
    const store = new ProjectStore(options?.storage ?? (await import('./project/projectStore')).WebStorageAdapter.local());
    return new NexoraEngine(engine, store, status);
  }

  // --- Lifecycle (delegated to core) ---
  get state(): EngineState {
    return this.engine.state;
  }

  get renderer(): RendererStatus | null {
    return this.rendererStatus;
  }

  get logs(): Log {
    return Log.root_;
  }

  /** Recent structured log entries captured by the engine logger (ring buffer). */
  get recentLogs(): readonly LogEntry[] {
    return this.engine.log.getRecent();
  }

  onEvent<K extends keyof EngineEvents>(type: K, handler: (payload: EngineEvents[K]) => void): () => void {
    return this.engine.bus.on(type, handler);
  }

  start(): void {
    this.engine.start();
  }

  pause(): void {
    this.engine.pause();
  }

  resume(): void {
    this.engine.resume();
  }

  dispose(): void {
    this.engine.dispose();
  }

  // --- Projects ---
  async loadProject(projectId: string): Promise<ProjectBundle> {
    const raw = await this.store.loadProject(projectId);
    if (!raw) throw new Error(`Project "${projectId}" not found`);
    const doc = raw as { manifest?: { formatVersion?: number; engineRange?: { min: number; max: number } } };
    const compat = checkCompatibility(
      { formatVersion: doc.manifest?.formatVersion ?? 1, ...raw },
      PROJECT_FORMAT_VERSION,
      doc.manifest?.engineRange ?? { min: 1, max: PROJECT_FORMAT_VERSION },
    );
    if (!compat.canLoad) throw new Error(compat.reason ?? 'project is not loadable');
    const bundle = raw as ProjectBundle;
    const validation = validateProjectBundle(bundle);
    if (!validation.valid) throw new Error(`Project failed validation: ${validation.errors.join('; ')}`);
    return bundle;
  }

  async saveProject(entry: ProjectIndexEntry, bundle: ProjectBundle): Promise<void> {
    const validation = validateProjectBundle(bundle);
    if (!validation.valid) throw new Error(`Refusing to save invalid project: ${validation.errors.join('; ')}`);
    await this.store.saveProject(entry, bundle);
  }

  async listProjects(): Promise<ProjectIndexEntry[]> {
    return this.store.listProjects();
  }

  async deleteProject(projectId: string): Promise<void> {
    await this.store.deleteProject(projectId);
  }

  // --- Scenes ---
  createScene(name: string): Scene {
    return new Scene(createSceneData(name));
  }

  addEntity(scene: Scene, name: string, parent: string | null = null) {
    return scene.addEntity(name, parent);
  }
}

export type { ProjectBundle, ProjectIndexEntry };
