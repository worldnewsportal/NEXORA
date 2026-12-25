/**
 * Typed event bus with safe unsubscribe and dispose.
 * Handlers are isolated: a throwing handler is reported via the
 * onHandlerError hook and does not break other handlers.
 */
export class EventBus<Events extends Record<string, unknown>> {
  private handlers = new Map<keyof Events, Set<(payload: unknown) => void>>();
  private disposed = false;

  constructor(private readonly onHandlerError?: (error: unknown, eventType: keyof Events) => void) {}

  on<K extends keyof Events>(type: K, handler: (payload: Events[K]) => void): () => void {
    if (this.disposed) throw new Error('EventBus is disposed');
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    const wrapped = handler as (payload: unknown) => void;
    set.add(wrapped);
    return () => {
      set!.delete(wrapped);
      if (set!.size === 0) this.handlers.delete(type);
    };
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    if (this.disposed) throw new Error('EventBus is disposed');
    const set = this.handlers.get(type);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        handler(payload);
      } catch (error) {
        if (this.onHandlerError) this.onHandlerError(error, type);
      }
    }
  }

  clearType<K extends keyof Events>(type: K): void {
    this.handlers.delete(type);
  }

  dispose(): void {
    this.handlers.clear();
    this.disposed = true;
  }
}
