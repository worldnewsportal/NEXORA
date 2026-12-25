/**
 * NEXORA public SDK surface. Game creators import from here; deep imports
 * into internal modules are reserved for the editor/tooling layers.
 */
export { Engine } from './core/engine';
export type { EngineConfig, EngineHooks, EngineState } from './core/engine';
export type { EngineEvents } from './core/state';
export { EventBus } from './core/eventBus';
export { Logger, Log } from './core/logger';
export type { LogEntry, LogLevel, LogSink } from './core/logger';
export { ServiceRegistry } from './core/serviceRegistry';
export { Time } from './core/time';
export type { TickResult } from './core/time';
export { resolveConfig, validateConfig } from './core/config';
export type { EngineConfigValidation } from './core/config';
export { generateId, isValidIdFormat } from './core/ids';

export { NexoraEngine } from './NexoraEngine';
export { Scene } from './scene/scene';
export {
  createSceneData,
  createEntity,
  createComponent,
  TRANSFORM_DEFAULT,
} from './scene/sceneData';
export type { SceneData, SceneEntityData, SceneComponentData, ComponentTypeName, TransformData } from './scene/sceneData';
export { validateScene, findCyclicEntities } from './scene/sceneValidate';

export {
  PROJECT_FORMAT_VERSION,
  validateManifest,
  validateProjectBundle,
} from './project/projectFormat';
export type {
  ProjectManifest,
  ProjectBundle,
  AssetMetadata,
  InputBindingData,
  PhysicsSettings,
} from './project/projectFormat';
export { checkCompatibility, migrateDocument } from './project/projectMigrate';
export { ProjectStore, WebStorageAdapter, MemoryStorageAdapter } from './project/projectStore';
export type { StorageAdapter, ProjectIndexEntry } from './project/projectStore';

export { createRendererAdapter, detectCapabilities } from './render/rendererAdapter';
export { WebGLRendererAdapter } from './render/webglAdapter';
export type { IRendererAdapter, RendererBackend, RendererCapabilities, RendererStatus } from './render/rendererAdapter';
export { QUALITY_TIERS, TIER_SETTINGS, tierForDevice, resolveTierSettings } from './render/quality';
export type { QualityTier, TierSettings, PartialTierOverrides } from './render/quality';

// --- Platform adapter (Phase 2/8) ---
export { createWebPlatformAdapter, detectPlatform } from './platform/platform';
export type { PlatformAdapter, PlatformCapabilities, PlatformKind } from './platform/platform';

// --- Assets (Phase 5) ---
export {
  MemoryAssetStore,
  IndexedDbAssetStore,
  importAssetFile,
  kindForFile,
  hashBytes,
  assetMeta,
  MAX_ASSET_BYTES,
} from './assets/assetStore';
export type { AssetKind, AssetMeta, AssetStorage, StoredAsset, ImportAssetResult } from './assets/assetStore';
export { parseModel, validateModelBytes, disposeModel, fitModelToSize } from './assets/gltfImport';
export type { ImportedModel, ModelStats, ModelValidation } from './assets/gltfImport';
export { buildProjectArchive, readProjectArchive, ARCHIVE_FORMAT, ARCHIVE_APP_VERSION } from './project/archive';
export type { ParsedProjectArchive } from './project/archive';

// --- Input / Audio / Animation (Phase 5/6) ---
export { InputManager, DEFAULT_INPUT_BINDINGS } from './input/inputManager';
export type { ActionBinding, InputConfig, InputSnapshot } from './input/inputManager';
export { AudioSystem } from './audio/audioSystem';
export type { AudioStatus, BusName, ToneOptions } from './audio/audioSystem';
export { AnimationController } from './animation/animationController';
export type { ClipInfo } from './animation/animationController';

// --- Physics adapter (Phase 6, Rapier lazy-loaded) ---
export { RapierPhysicsWorld, createRapierWorld, loadRapier } from './physics/physicsWorld';
export type {
  PhysicsBodyDesc,
  PhysicsBodyType,
  PhysicsCollider,
  PhysicsTransform,
  PhysicsWorld,
  RaycastHit,
  CollisionEvent,
} from './physics/physicsWorld';

// --- Navigation / AI / Scripting (Phase 7) ---
export { NavigationGrid } from './navigation/navGrid';
export type { Vec2, GridOptions, PathResult } from './navigation/navGrid';
export { StateMachine, createSentryBrain, DEFAULT_SENTRY_CONFIG } from './ai/behavior';
export type { FsmState, SentryState, SentryBrain, SentryBrainConfig, SentryContext } from './ai/behavior';
export { ScriptSystem, defineScript } from './script/scriptSystem';
export type {
  Vec3,
  NexoraScript,
  ScriptContext,
  ScriptEntityHandle,
  ScriptError,
  ScriptMetrics,
  ScriptPhysicsApi,
  ScriptUiApi,
} from './script/scriptSystem';
