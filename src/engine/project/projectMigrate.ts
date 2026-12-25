import type { QualityTier } from '../render/quality';

/**
 * Project format migrations. Each step upgrades a document from version N
 * to N+1. Unknown user data is preserved via `extra`, never discarded.
 */

export interface VersionedDoc {
  formatVersion: number;
  [key: string]: unknown;
}

type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;

/** Example forward-migration skeleton: v1 → v2 (none needed yet). */
const MIGRATIONS: Migration[] = [];

export function migrateDocument(doc: VersionedDoc): { migrated: VersionedDoc; applied: number } {
  let current = doc as unknown as Record<string, unknown>;
  let version = current.formatVersion as number;
  let applied = 0;
  while (version < MIGRATIONS.length + 1 && applied <= MIGRATIONS.length) {
    const migration = MIGRATIONS[version - 1];
    if (!migration) break;
    current = migration(current);
    version = current.formatVersion as number;
    applied++;
  }
  return { migrated: current as unknown as VersionedDoc, applied };
}

export interface LoadCompatibilityResult {
  canLoad: boolean;
  reason?: string;
  migratedDoc?: VersionedDoc;
}

/** Check engine compatibility range against the current format version. */
export function checkCompatibility(
  doc: VersionedDoc,
  currentVersion: number,
  engineRange: { min: number; max: number },
): LoadCompatibilityResult {
  if (typeof doc.formatVersion !== 'number') {
    return { canLoad: false, reason: 'missing formatVersion' };
  }
  if (currentVersion < engineRange.min) {
    return { canLoad: false, reason: `project requires engine format >= ${engineRange.min} (current ${currentVersion})` };
  }
  if (doc.formatVersion > currentVersion) {
    return {
      canLoad: false,
      reason: `project format ${doc.formatVersion} is newer than this engine supports (${currentVersion})`,
    };
  }
  const migrated = migrateDocument(doc);
  return { canLoad: true, migratedDoc: migrated.migrated, reason: migrated.applied > 0 ? `migrated ${migrated.applied} step(s)` : undefined };
}

export type { QualityTier };
