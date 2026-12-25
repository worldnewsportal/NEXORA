import type { QualityTier } from '../render/quality';

/**
 * Web Storage API adapter for project persistence. Works in browsers and
 * Android/iOS WebViews. Platform shells (Capacitor) implement the same
 * interface with native storage later.
 */
export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export class WebStorageAdapter implements StorageAdapter {
  constructor(private readonly storage: Storage) {}

  static local(): WebStorageAdapter {
    return new WebStorageAdapter(window.localStorage);
  }

  static session(): WebStorageAdapter {
    return new WebStorageAdapter(window.sessionStorage);
  }

  async getItem(key: string): Promise<string | null> {
    return this.storage.getItem(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    this.storage.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.storage.removeItem(key);
  }

  async keys(): Promise<string[]> {
    return Object.keys(this.storage);
  }
}

/** In-memory adapter for tests and fallbacks. */
export class MemoryStorageAdapter implements StorageAdapter {
  private map = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.map.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.map.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.map.delete(key);
  }

  async keys(): Promise<string[]> {
    return [...this.map.keys()];
  }
}

export const PROJECT_INDEX_KEY = 'nexora:projects';
export const projectKey = (id: string): string => `nexora:project:${id}`;

export interface ProjectIndexEntry {
  projectId: string;
  name: string;
  updatedAt: number;
  quality: QualityTier;
}

export class ProjectStore {
  constructor(private readonly storage: StorageAdapter) {}

  async listProjects(): Promise<ProjectIndexEntry[]> {
    const raw = await this.storage.getItem(PROJECT_INDEX_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async saveProject(entry: ProjectIndexEntry, bundle: unknown): Promise<void> {
    await this.storage.setItem(projectKey(entry.projectId), JSON.stringify(bundle));
    const projects = await this.listProjects();
    const next = projects.filter((p) => p.projectId !== entry.projectId);
    next.push(entry);
    await this.storage.setItem(PROJECT_INDEX_KEY, JSON.stringify(next));
  }

  async loadProject(projectId: string): Promise<unknown | null> {
    const raw = await this.storage.getItem(projectKey(projectId));
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async deleteProject(projectId: string): Promise<void> {
    await this.storage.removeItem(projectKey(projectId));
    const projects = await this.listProjects();
    await this.storage.setItem(
      PROJECT_INDEX_KEY,
      JSON.stringify(projects.filter((p) => p.projectId !== projectId)),
    );
  }
}

export type { QualityTier };
