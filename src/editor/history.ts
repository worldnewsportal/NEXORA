export interface HistoryEntry {
  label: string;
  snapshot: string;
}

/**
 * Snapshot-based undo/redo stack (Phase 4). Small scenes serialize in well
 * under a millisecond; capped to avoid unbounded memory on phones.
 */
export class History {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private lastCoalesceKey: string | null = null;
  private lastCoalesceTime = 0;

  constructor(private readonly limit = 60) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  get undoLabel(): string | null {
    return this.undoStack.length ? this.undoStack[this.undoStack.length - 1].label : null;
  }
  get redoLabel(): string | null {
    return this.redoStack.length ? this.redoStack[this.redoStack.length - 1].label : null;
  }
  get size(): number {
    return this.undoStack.length;
  }

  /**
   * Record the state BEFORE a change. `coalesceKey` merges rapid edits of the
   * same control (e.g. slider drags) into one undo step.
   */
  push(label: string, snapshotBefore: string, coalesceKey?: string, now: number = Date.now()): void {
    if (coalesceKey && this.lastCoalesceKey === coalesceKey && now - this.lastCoalesceTime < 900) {
      this.lastCoalesceTime = now;
      this.redoStack = [];
      return;
    }
    this.undoStack.push({ label, snapshot: snapshotBefore });
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
    this.lastCoalesceKey = coalesceKey ?? null;
    this.lastCoalesceTime = now;
  }

  undo(currentSnapshot: string): HistoryEntry | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push({ label: entry.label, snapshot: currentSnapshot });
    this.lastCoalesceKey = null;
    return entry;
  }

  redo(currentSnapshot: string): HistoryEntry | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push({ label: entry.label, snapshot: currentSnapshot });
    this.lastCoalesceKey = null;
    return entry;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.lastCoalesceKey = null;
  }
}
