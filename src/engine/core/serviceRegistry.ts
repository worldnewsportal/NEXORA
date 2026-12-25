import type { EventBus } from './eventBus';
import type { Logger } from './logger';

/**
 * Minimal service registry: named lazy services with ownership.
 * Created on demand via factory, disposed with the registry (which the
 * engine disposes last). Not a global singleton — the engine owns it.
 */
export class ServiceRegistry {
  private factories = new Map<string, (registry: ServiceRegistry) => unknown>();
  private instances = new Map<string, { service: unknown; dispose: () => void }>();
  private disposing = false;

  constructor(
    private readonly logger?: Logger,
    private readonly bus?: EventBus<Record<string, unknown>>,
  ) {}

  register<T>(name: string, factory: (registry: ServiceRegistry) => T, dispose?: (service: T) => void): void {
    if (this.instances.has(name)) throw new Error(`Service "${name}" already instantiated`);
    if (this.factories.has(name)) throw new Error(`Service "${name}" already registered`);
    this.factories.set(name, (registry) => {
      const service = factory(registry);
      this.instances.set(name, { service, dispose: () => dispose?.(service) });
      return service;
    });
  }

  get<T>(name: string): T {
    const factory = this.factories.get(name);
    if (!factory) throw new Error(`Service "${name}" is not registered`);
    if (!this.instances.has(name)) factory(this);
    return this.instances.get(name)!.service as T;
  }

  has(name: string): boolean {
    return this.factories.has(name);
  }

  isInstantiated(name: string): boolean {
    return this.instances.has(name);
  }

  dispose(): void {
    this.disposing = true;
    for (const [name, entry] of [...this.instances].reverse()) {
      try {
        entry.dispose();
      } catch (error) {
        this.logger?.warn(`Service "${name}" threw during dispose`, { error: String(error) });
      }
    }
    this.instances.clear();
    this.factories.clear();
    this.bus?.dispose();
  }
}
