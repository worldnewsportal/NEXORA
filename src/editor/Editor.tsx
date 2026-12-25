import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Crosshair,
  Layers,
  Magnet,
  Move,
  PackagePlus,
  Play,
  Redo2,
  RotateCw,
  Save,
  Scaling,
  Settings,
  SlidersHorizontal,
  Terminal,
  Undo2,
  Video,
  type LucideIcon,
} from 'lucide-react';
import {
  assetMeta,
  buildProjectArchive,
  detectPlatform,
  disposeModel,
  generateId,
  importAssetFile,
  IndexedDbAssetStore,
  MemoryAssetStore,
  NexoraEngine,
  parseModel,
  readProjectArchive,
  Scene,
  tierForDevice,
  validateModelBytes,
  type AssetMeta,
  type AssetStorage,
  type EngineState,
  type LogEntry,
  type ProjectBundle,
  type ProjectIndexEntry,
  type ProjectManifest,
  type QualityTier,
  type RendererStatus,
} from '@/engine';
import { AssetsPanel } from './AssetsPanel';
import { ConsolePanel } from './ConsolePanel';
import { HierarchyPanel } from './HierarchyPanel';
import { InspectorPanel, type TransformField } from './InspectorPanel';
import { ProjectsSheet } from './ProjectsSheet';
import { ScriptsPanel } from './ScriptsPanel';
import { SettingsSheet } from './SettingsSheet';
import { createModelProvider } from './modelProvider';
import {
  addEmptyEntity,
  addModelEntity,
  addPhysicsComponent,
  addPrimitiveEntity,
  deleteEntity,
  duplicateEntity,
  removeComponent,
  renameEntity,
  reparentEntity,
  restoreScene,
  snapshotScene,
  type ShapeName,
} from './sceneOps';
import { History } from './history';
import { dirFor, translate } from './i18n';
import { DEFAULT_SETTINGS, QUALITY_CHOICES, type EditorSettings, type Tab } from './types';
import { ViewportRenderer, type TransformMode, type ViewportStats } from './viewport';
import { createBundle, createSceneForTemplate, newProjectId, type TemplateId } from '@/runtime/templates';
import { GameOverlay } from '@/runtime/GameOverlay';
import { PlaySession } from '@/runtime/PlaySession';

const SETTINGS_KEY = 'nexora:editor:settings:v1';

function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<EditorSettings>;
    return {
      lang: parsed.lang === 'ar' ? 'ar' : 'en',
      quality: QUALITY_CHOICES.includes(parsed.quality as QualityTier) ? (parsed.quality as QualityTier) : null,
      leftHanded: parsed.leftHanded === true,
      showProfiler: parsed.showProfiler === true,
      onboardingDone: parsed.onboardingDone === true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function quatFromYawDeg(deg: number): [number, number, number, number] {
  const half = (deg * Math.PI) / 360;
  return [0, Math.sin(half), 0, Math.cos(half)];
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function safeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9\u0600-\u06FF._-]+/g, '_').slice(0, 64) || 'project';
}

function guessMime(name: string): string {
  const l = name.toLowerCase();
  if (l.endsWith('.glb')) return 'model/gltf-binary';
  if (l.endsWith('.gltf')) return 'model/gltf+json';
  if (l.endsWith('.png')) return 'image/png';
  if (l.endsWith('.jpg') || l.endsWith('.jpeg')) return 'image/jpeg';
  if (l.endsWith('.mp3')) return 'audio/mpeg';
  if (l.endsWith('.wav')) return 'audio/wav';
  if (l.endsWith('.ogg')) return 'audio/ogg';
  return 'application/octet-stream';
}

interface ActiveProject {
  entry: ProjectIndexEntry;
  manifest: ProjectManifest;
  sceneId: string;
}

interface ToastState {
  id: number;
  text: string;
  kind: 'info' | 'warn' | 'error';
}

export default function Editor() {
  // --- Persistent settings ---
  const [settings, setSettings] = useState<EditorSettings>(() => loadSettings());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [recommended, setRecommended] = useState<QualityTier>('balanced');
  const recommendedRef = useRef<QualityTier>('balanced');
  recommendedRef.current = recommended;
  const currentQuality = useCallback((): QualityTier => settingsRef.current.quality ?? recommendedRef.current, []);

  // --- Core state ---
  const [engineReady, setEngineReady] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectIndexEntry[]>([]);
  const [, setVersion] = useState(0);
  const versionRef = useRef(0);
  const [scene, setScene] = useState<Scene | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const [active, setActive] = useState<ActiveProject | null>(null);
  const activeRef = useRef<ActiveProject | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const dirtyRef = useRef(false);
  const [engineState, setEngineState] = useState<EngineState>('created');
  const [rendererInfo, setRendererInfo] = useState<RendererStatus | null>(null);
  const [stats, setStats] = useState<ViewportStats | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const logsClearAtRef = useRef(0);
  const [tab, setTab] = useState<Tab>('hierarchy');
  const [desktopDrawer, setDesktopDrawer] = useState<'console' | 'assets' | 'scripts'>('console');
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [gizmoMode, setGizmoMode] = useState<TransformMode>('translate');
  const [snap, setSnap] = useState(false);

  // --- Assets ---
  const [assetMetas, setAssetMetas] = useState<AssetMeta[]>([]);
  const assetMetasRef = useRef<AssetMeta[]>([]);
  const [assetsBusy, setAssetsBusy] = useState(false);
  const [assetError, setAssetError] = useState<string | null>(null);
  const [assetMessage, setAssetMessage] = useState<string | null>(null);

  // --- Play mode ---
  const [playMode, setPlayMode] = useState(false);
  const playModeRef = useRef(false);
  playModeRef.current = playMode;
  const [playSession, setPlaySession] = useState<PlaySession | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const [playLoading, setPlayLoading] = useState(false);
  const lastPlayReportRef = useRef<Record<string, unknown> | null>(null);

  // --- Refs to engine objects ---
  const engineRef = useRef<NexoraEngine | null>(null);
  const viewportRef = useRef<ViewportRenderer | null>(null);
  const historyRef = useRef(new History(60));
  const assetStoreRef = useRef<AssetStorage | null>(null);
  const modelProviderRef = useRef(createModelProvider(new MemoryAssetStore()));
  const editorCanvasRef = useRef<HTMLCanvasElement>(null);
  const playCanvasRef = useRef<HTMLCanvasElement>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const lastStatsAtRef = useRef(0);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(settingsRef.current.lang, key, vars), []);

  // Create persistent asset store once.
  useEffect(() => {
    const store: AssetStorage = typeof indexedDB !== 'undefined' ? new IndexedDbAssetStore() : new MemoryAssetStore();
    assetStoreRef.current = store;
    modelProviderRef.current = createModelProvider(store);
  }, []);

  // Apply language direction to the document.
  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = dirFor(settings.lang);
  }, [settings.lang]);

  const pushToast = useCallback((text: string, kind: ToastState['kind'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToast({ id, text, kind });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 2800);
  }, []);

  const bump = useCallback(() => {
    versionRef.current++;
    setVersion(versionRef.current);
  }, []);

  const setSelectedBoth = useCallback((id: string | null) => {
    selectedRef.current = id;
    setSelectedId(id);
  }, []);

  const setSceneBoth = useCallback((sc: Scene | null) => {
    sceneRef.current = sc;
    setScene(sc);
  }, []);

  const setActiveBoth = useCallback((a: ActiveProject | null) => {
    activeRef.current = a;
    setActive(a);
  }, []);

  const setAssetMetasBoth = useCallback((metas: AssetMeta[]) => {
    assetMetasRef.current = metas;
    setAssetMetas(metas);
  }, []);

  // --- Saving ---
  const saveActive = useCallback(
    async (opts?: { silent?: boolean }): Promise<boolean> => {
      const eng = engineRef.current;
      const a = activeRef.current;
      const sc = sceneRef.current;
      if (!eng || !a || !sc) return false;
      setSaveState('saving');
      try {
        const manifest: ProjectManifest = {
          ...a.manifest,
          startupSceneId: sc.id,
          sceneIds: [sc.id],
          quality: currentQuality(),
          assetRegistry: assetMetasRef.current.map(({ id, name, mimeType, sizeBytes, addedAt }) => ({ id, name, mimeType, sizeBytes, addedAt })),
        };
        const bundle: ProjectBundle = { manifest, scenes: { [sc.id]: sc.data } };
        const entry: ProjectIndexEntry = { ...a.entry, name: manifest.name, updatedAt: Date.now(), quality: manifest.quality };
        await eng.saveProject(entry, bundle);
        const next: ActiveProject = { ...a, entry, manifest };
        activeRef.current = next;
        setActive(next);
        dirtyRef.current = false;
        setSaveState('saved');
        const list = await eng.listProjects();
        setProjects(list);
        if (!opts?.silent) pushToast(t('saved'));
        return true;
      } catch (err) {
        dirtyRef.current = true;
        setSaveState('dirty');
        pushToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
        return false;
      }
    },
    [currentQuality, pushToast, t],
  );

  const scheduleAutosave = useCallback(() => {
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      if (dirtyRef.current) void saveActive({ silent: true });
    }, 2500);
  }, [saveActive]);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setSaveState('dirty');
    scheduleAutosave();
  }, [scheduleAutosave]);

  // --- Open project ---
  const openProjectById = useCallback(
    async (entry: ProjectIndexEntry): Promise<boolean> => {
      const eng = engineRef.current;
      if (!eng) return false;
      setProjectBusy(true);
      setProjectError(null);
      try {
        const bundle = await eng.loadProject(entry.projectId);
        const sceneId = bundle.manifest.startupSceneId ?? bundle.manifest.sceneIds[0];
        const raw = bundle.scenes[sceneId];
        if (!raw) throw new Error('Project has no startup scene');
        const sc = new Scene(structuredClone(raw));
        const manifest = structuredClone(bundle.manifest);
        setSceneBoth(sc);
        setActiveBoth({ entry, manifest, sceneId });
        const first = sc.data.rootOrder[0] ?? Object.keys(sc.data.entities)[0] ?? null;
        setSelectedBoth(first);
        historyRef.current.clear();
        dirtyRef.current = false;
        setSaveState('saved');
        const store = assetStoreRef.current;
        const metas: AssetMeta[] = await Promise.all(
          manifest.assetRegistry.map(async (a) => {
            const stored = store ? await store.get(a.id) : null;
            if (stored) return assetMeta(stored);
            return { ...a, kind: kindForLoose(a.name, a.mimeType), hash: '' };
          }),
        );
        setAssetMetasBoth(metas);
        setAssetError(null);
        setAssetMessage(null);
        setTab('hierarchy');
        viewportRef.current?.sync(sc, first);
        setProjects(await eng.listProjects());
        return true;
      } catch (err) {
        setProjectError(err instanceof Error ? err.message : String(err));
        return false;
      } finally {
        setProjectBusy(false);
      }
    },
    [setActiveBoth, setAssetMetasBoth, setSceneBoth, setSelectedBoth],
  );

  const openProjectRef = useRef(openProjectById);
  openProjectRef.current = openProjectById;

  // --- Engine + viewport initialization ---
  const gizmoHandlerRef = useRef<(id: string, phase: 'start' | 'change' | 'end') => void>(() => {});
  useEffect(() => {
    let cancelled = false;
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    let engine: NexoraEngine | null = null;
    let viewport: ViewportRenderer | null = null;
    try {
      viewport = new ViewportRenderer(
        canvas,
        {
          onSelect: (id) => {
            if (id !== selectedRef.current) setSelectedBoth(id);
          },
          onEntityChanged: (id, phase) => gizmoHandlerRef.current(id, phase),
          onContextLost: (lost) => setContextLost(lost),
        },
        modelProviderRef.current,
        settingsRef.current.quality ?? recommendedRef.current,
      );
    } catch (err) {
      setFatalError(`WebGL 2 viewport could not start: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    viewportRef.current = viewport;
    viewport.observe(canvas.parentElement);
    viewport.setTransformMode('translate', false);

    (async () => {
      try {
        const eng = await NexoraEngine.create({
          hooks: {
            onStart: () => setEngineState(eng.state),
            onTick: (_delta, _steps, simTime) => {
              if (playModeRef.current) return;
              viewport?.frame(simTime, selectedRef.current);
              const now = performance.now();
              if (now - lastStatsAtRef.current > 500) {
                lastStatsAtRef.current = now;
                setStats(viewport!.getStats());
                setEngineState(eng.state);
                const all = eng.recentLogs;
                setLogs([...all].filter((e) => e.time >= logsClearAtRef.current).slice(-140) as LogEntry[]);
              }
            },
          },
        });
        if (cancelled) {
          eng.dispose();
          return;
        }
        engine = eng;
        engineRef.current = eng;
        setRendererInfo(eng.renderer);
        setEngineState(eng.state);

        const caps = detectPlatform();
        const rec = tierForDevice(eng.renderer?.capabilities.maxTextureSize ?? null, caps.webgpu, caps.deviceMemoryGB);
        recommendedRef.current = rec;
        setRecommended(rec);
        if (settingsRef.current.quality === null && rec !== viewport!.getQuality()) {
          viewport!.setQuality(rec);
        }
        eng.start();

        let entries = await eng.listProjects();
        if (cancelled) return;
        if (entries.length === 0) {
          const seedScene = createSceneForTemplate('arena', 'World 01');
          const id = newProjectId();
          const bundle = createBundle(id, 'Neon Arena', seedScene, rec);
          await eng.saveProject({ projectId: id, name: 'Neon Arena', updatedAt: Date.now(), quality: rec }, bundle);
          entries = await eng.listProjects();
        }
        setProjects(entries);
        const recent = [...entries].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        if (recent) await openProjectRef.current(recent);
        if (!cancelled) {
          setEngineReady(true);
          setLogs([...eng.recentLogs].slice(-140) as LogEntry[]);
        }
      } catch (err) {
        if (!cancelled) setFatalError(`Engine initialization failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    })();

    return () => {
      cancelled = true;
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      try {
        engine?.dispose();
      } catch {
        /* already disposed */
      }
      viewport?.dispose();
      if (viewportRef.current === viewport) viewportRef.current = null;
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-sync viewport when React state changes (mutations bump the version counter).
  useEffect(() => {
    if (playMode) return;
    viewportRef.current?.sync(scene, selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, selectedId, playMode, versionKey()]);

  function versionKey(): number {
    return versionRef.current;
  }

  useEffect(() => {
    viewportRef.current?.setTransformMode(gizmoMode, snap);
  }, [gizmoMode, snap]);

  // --- Mutations with undo/redo ---
  const applyMutation = useCallback(
    (
      label: string,
      fn: (sc: Scene) => void,
      opts?: { coalesceKey?: string; select?: string | null },
    ) => {
      const sc = sceneRef.current;
      if (!sc) return;
      historyRef.current.push(label, snapshotScene(sc), opts?.coalesceKey);
      fn(sc);
      if (opts?.select !== undefined) setSelectedBoth(opts.select);
      else if (selectedRef.current && !sc.data.entities[selectedRef.current]) setSelectedBoth(null);
      bump();
      markDirty();
      viewportRef.current?.sync(sc, selectedRef.current);
    },
    [bump, markDirty, setSelectedBoth],
  );

  // Transform gizmo drags bypass React: snapshot at start, mark dirty at end.
  gizmoHandlerRef.current = (id, phase) => {
    const sc = sceneRef.current;
    if (!sc) return;
    if (phase === 'start') {
      historyRef.current.push('Transform', snapshotScene(sc));
    } else if (phase === 'change') {
      if (!dirtyRef.current) markDirty();
      void id;
    } else if (phase === 'end') {
      bump();
      markDirty();
      viewportRef.current?.sync(sc, selectedRef.current);
    }
  };

  const undo = useCallback(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    const entry = historyRef.current.undo(snapshotScene(sc));
    if (!entry) {
      pushToast('Nothing to undo');
      return;
    }
    const restored = restoreScene(entry.snapshot);
    setSceneBoth(restored);
    const sel = selectedRef.current;
    setSelectedBoth(sel && restored.data.entities[sel] ? sel : (restored.data.rootOrder[0] ?? Object.keys(restored.data.entities)[0] ?? null));
    bump();
    markDirty();
    viewportRef.current?.sync(restored, selectedRef.current);
    pushToast(`Undo: ${entry.label}`);
  }, [bump, markDirty, pushToast, setSceneBoth, setSelectedBoth]);

  const redo = useCallback(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    const entry = historyRef.current.redo(snapshotScene(sc));
    if (!entry) {
      pushToast('Nothing to redo');
      return;
    }
    const restored = restoreScene(entry.snapshot);
    setSceneBoth(restored);
    const sel = selectedRef.current;
    setSelectedBoth(sel && restored.data.entities[sel] ? sel : (restored.data.rootOrder[0] ?? Object.keys(restored.data.entities)[0] ?? null));
    bump();
    markDirty();
    viewportRef.current?.sync(restored, selectedRef.current);
    pushToast(`Redo: ${entry.label}`);
  }, [bump, markDirty, pushToast, setSceneBoth, setSelectedBoth]);

  // Keyboard shortcuts (not while typing / in play mode).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (playModeRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveActive();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [redo, saveActive, undo]);

  // Warn before leaving with unsaved changes + save on pagehide.
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const pageHide = () => {
      if (dirtyRef.current) void saveActive({ silent: true });
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', pageHide);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', pageHide);
    };
  }, [saveActive]);

  // --- Project actions ---
  const createProject = useCallback(
    async (name: string, template: TemplateId) => {
      const eng = engineRef.current;
      if (!eng) return;
      setProjectBusy(true);
      setProjectError(null);
      try {
        const sc = createSceneForTemplate(template, 'World 01');
        const projectId = newProjectId();
        const quality = currentQuality();
        const bundle = createBundle(projectId, name, sc, quality);
        const entry: ProjectIndexEntry = { projectId, name, updatedAt: Date.now(), quality };
        await eng.saveProject(entry, bundle);
        await openProjectById(entry);
        setProjectsOpen(false);
        pushToast(`Created "${name}"`);
      } catch (err) {
        setProjectError(err instanceof Error ? err.message : String(err));
      } finally {
        setProjectBusy(false);
      }
    },
    [currentQuality, openProjectById, pushToast],
  );

  const deleteProject = useCallback(
    async (entry: ProjectIndexEntry) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (!window.confirm(`Delete project "${entry.name}"? This cannot be undone.`)) return;
      setProjectBusy(true);
      try {
        await eng.deleteProject(entry.projectId);
        const remaining = await eng.listProjects();
        setProjects(remaining);
        if (activeRef.current?.entry.projectId === entry.projectId) {
          setSceneBoth(null);
          setActiveBoth(null);
          setSelectedBoth(null);
          historyRef.current.clear();
          viewportRef.current?.sync(null, null);
          if (remaining.length > 0) {
            const recent = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt)[0];
            await openProjectById(recent);
          } else {
            setProjectsOpen(true);
          }
        }
        pushToast(`Deleted "${entry.name}"`);
      } catch (err) {
        setProjectError(err instanceof Error ? err.message : String(err));
      } finally {
        setProjectBusy(false);
      }
    },
    [openProjectById, pushToast, setActiveBoth, setSceneBoth, setSelectedBoth],
  );

  // --- Assets ---
  const importFiles = useCallback(
    async (files: File[]) => {
      const store = assetStoreRef.current;
      if (!store || !activeRef.current) return;
      setAssetsBusy(true);
      setAssetError(null);
      setAssetMessage(null);
      const added: AssetMeta[] = [];
      try {
        for (const file of files) {
          const data = await file.arrayBuffer();
          const mimeType = file.type || guessMime(file.name);
          const kind = kindForLoose(file.name, mimeType);
          let info: string | null = null;
          if (kind === 'model') {
            const validation = validateModelBytes(file.name, data);
            if (!validation.ok) throw new Error(`${file.name}: ${validation.error}`);
            const parsed = await parseModel(file.name, data);
            const s = parsed.stats;
            info = `${file.name}: ${s.meshes} mesh · ${s.triangles.toLocaleString()} tris · ${s.materials} mat · ${s.textures} tex · ${s.animations} clips${s.warnings.length ? ` · ⚠ ${s.warnings[0]}` : ''}`;
            disposeModel(parsed.object);
          }
          const { asset, duplicateOf } = await importAssetFile({ name: file.name, mimeType, data }, store, assetMetasRef.current);
          if (duplicateOf) {
            setAssetMessage(`${t('duplicateDetected')}: ${asset.name}`);
            continue;
          }
          added.push(assetMeta(asset));
          if (info) setAssetMessage(info);
        }
        if (added.length > 0) {
          setAssetMetasBoth([...assetMetasRef.current, ...added]);
          pushToast(`${added.length} ${t('assets')} +`);
          await saveActive({ silent: true });
        }
      } catch (err) {
        setAssetError(`${t('assetImportError')}: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setAssetsBusy(false);
      }
    },
    [pushToast, saveActive, setAssetMetasBoth, t],
  );

  const addModelToScene = useCallback(
    (asset: AssetMeta) => {
      let newId: string | null = null;
      applyMutation('Add model', (sc) => {
        const e = addModelEntity(sc, asset.id, asset.name.replace(/\.(glb|gltf)$/i, ''));
        newId = e.id;
      });
      if (newId) setSelectedBoth(newId);
    },
    [applyMutation, setSelectedBoth],
  );

  const deleteAsset = useCallback(
    async (asset: AssetMeta) => {
      const store = assetStoreRef.current;
      if (!store) return;
      const sc = sceneRef.current;
      const inUse = sc ? Object.values(sc.data.entities).some((e) => e.components.some((c) => c.data.modelAssetId === asset.id)) : false;
      if (inUse) {
        pushToast(t('assetInUse'), 'warn');
        return;
      }
      if (!window.confirm(`Delete asset "${asset.name}"?`)) return;
      try {
        await store.delete(asset.id);
        setAssetMetasBoth(assetMetasRef.current.filter((a) => a.id !== asset.id));
        await saveActive({ silent: true });
        pushToast(`Deleted asset "${asset.name}"`);
      } catch (err) {
        pushToast(`Delete failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
      }
    },
    [pushToast, saveActive, setAssetMetasBoth, t],
  );

  // --- Export / import archives & reports ---
  const exportArchive = useCallback(async () => {
    const store = assetStoreRef.current;
    if (!activeRef.current || !sceneRef.current || !store) return;
    const ok = await saveActive({ silent: true });
    if (!ok) return;
    try {
      const a = activeRef.current!;
      const sc = sceneRef.current!;
      const bundle: ProjectBundle = { manifest: a.manifest, scenes: { [sc.id]: sc.data } };
      const assets = [];
      for (const meta of assetMetasRef.current) {
        const stored = await store.get(meta.id);
        if (stored) assets.push(stored);
      }
      const bytes = buildProjectArchive(bundle, assets);
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), `${safeFilename(a.manifest.name)}.nexora`);
      pushToast(`Exported ${safeFilename(a.manifest.name)}.nexora`);
    } catch (err) {
      pushToast(`Export failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  }, [pushToast, saveActive]);

  const importArchive = useCallback(
    async (file: File) => {
      const eng = engineRef.current;
      const store = assetStoreRef.current;
      if (!eng || !store) return;
      setProjectBusy(true);
      setProjectError(null);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const parsed = readProjectArchive(bytes);
        for (const asset of parsed.assets) await store.put(asset);
        const manifest = parsed.bundle.manifest;
        const existing = await eng.listProjects();
        if (existing.some((p) => p.projectId === manifest.projectId)) {
          manifest.projectId = generateId('project');
        }
        const entry: ProjectIndexEntry = { projectId: manifest.projectId, name: manifest.name, updatedAt: Date.now(), quality: manifest.quality };
        await eng.saveProject(entry, parsed.bundle);
        await openProjectById(entry);
        setProjectsOpen(false);
        pushToast(`Imported "${manifest.name}"`);
      } catch (err) {
        setProjectError(`${t('invalidArchive')}: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setProjectBusy(false);
      }
    },
    [openProjectById, pushToast, t],
  );

  const exportReport = useCallback(() => {
    const report = {
      kind: 'nexora.benchmark',
      version: 1,
      timestamp: new Date().toISOString(),
      runtime: detectPlatform(),
      renderer: rendererInfo,
      editor: { stats, engineState, quality: currentQuality(), version: '0.10.0' },
      scene: sceneRef.current
        ? { entities: Object.keys(sceneRef.current.data.entities).length, name: sceneRef.current.name }
        : null,
      lastPlaySession: lastPlayReportRef.current,
      note: 'GPU memory and frame timing are best-effort browser estimates; see docs/performance/PROFILER.md',
    };
    downloadBlob(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), `nexora-report-${Date.now()}.json`);
    pushToast('Benchmark report exported');
  }, [currentQuality, engineState, pushToast, rendererInfo, stats]);

  // --- Scene operation handlers ---
  const addEntityAction = useCallback(
    (kind: ShapeName | 'empty') => {
      let newId: string | null = null;
      applyMutation(kind === 'empty' ? 'Add empty' : `Add ${kind}`, (sc) => {
        const e = kind === 'empty' ? addEmptyEntity(sc) : addPrimitiveEntity(sc, kind);
        newId = e.id;
      });
      if (newId) setSelectedBoth(newId);
    },
    [applyMutation, setSelectedBoth],
  );

  const duplicateAction = useCallback(
    (id: string) => {
      let newId: string | null = null;
      applyMutation('Duplicate', (sc) => {
        const e = duplicateEntity(sc, id);
        newId = e?.id ?? null;
      });
      if (newId) setSelectedBoth(newId);
    },
    [applyMutation, setSelectedBoth],
  );

  const deleteAction = useCallback(
    (id: string) => {
      applyMutation('Delete entity', (sc) => {
        deleteEntity(sc, id);
      });
    },
    [applyMutation],
  );

  const physicsHandler = useMemo(
    () => ({
      change: (patch: Record<string, unknown>, coalesceKey?: string) => {
        const id = selectedRef.current;
        if (!id) return;
        applyMutation(
          'Edit physics',
          (sc) => {
            const e = sc.data.entities[id];
            const comp = e?.components.find((c) => c.type === 'physics');
            if (comp) Object.assign(comp.data, patch);
          },
          { coalesceKey },
        );
      },
      add: () => {
        const id = selectedRef.current;
        if (!id) return;
        applyMutation('Add physics', (sc) => {
          const e = sc.data.entities[id];
          if (e) addPhysicsComponent(e);
        });
      },
      remove: () => {
        const id = selectedRef.current;
        if (!id) return;
        applyMutation('Remove physics', (sc) => {
          const e = sc.data.entities[id];
          if (e) removeComponent(e, 'physics');
        });
      },
    }),
    [applyMutation],
  );

  // --- Play mode ---
  const startPlay = useCallback(() => {
    if (!sceneRef.current) return;
    setPlayError(null);
    setPlayMode(true);
  }, []);

  const saveActiveRef = useRef(saveActive);
  saveActiveRef.current = saveActive;

  useEffect(() => {
    if (!playMode) return;
    let cancelled = false;
    let session: PlaySession | null = null;
    const eng = engineRef.current;
    (async () => {
      setPlayLoading(true);
      setPlayError(null);
      try {
        await saveActiveRef.current({ silent: true });
        if (cancelled) return;
        if (eng && eng.state === 'running') {
          eng.pause();
          setEngineState(eng.state);
        }
        const canvas = playCanvasRef.current;
        const sc = sceneRef.current;
        if (!canvas || !sc) throw new Error('No active scene to play');
        const s = await PlaySession.create({
          canvas,
          scene: sc,
          quality: currentQuality(),
          modelProvider: modelProviderRef.current,
          onLog: (message, level) => {
            setLogs((prev) => [
              ...prev.slice(-179),
              { level: level === 'warn' ? 'warn' : 'info', scope: 'play', message, time: Date.now() } as LogEntry,
            ]);
          },
        });
        if (cancelled) {
          s.dispose();
          return;
        }
        session = s;
        setPlaySession(s);
      } catch (err) {
        if (!cancelled) setPlayError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setPlayLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (session) lastPlayReportRef.current = session.getReport();
      session?.dispose();
      setPlaySession(null);
      setPlayLoading(false);
      try {
        if (eng && eng.state === 'paused' && sceneRef.current) {
          eng.resume();
          setEngineState(eng.state);
        }
      } catch {
        /* engine already disposed */
      }
      if (viewportRef.current && sceneRef.current) {
        viewportRef.current.sync(sceneRef.current, selectedRef.current);
        viewportRef.current.resize();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playMode]);

  // --- Settings ---
  const updateSettings = useCallback(
    (patch: Partial<EditorSettings>) => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        /* storage quota / private mode */
      }
      if (patch.quality !== undefined) {
        const q = next.quality ?? recommendedRef.current;
        viewportRef.current?.setQuality(q);
      }
    },
    [],
  );

  // --- Derived ---
  const selectedEntity = useMemo(() => {
    if (!scene || !selectedId) return null;
    return scene.data.entities[selectedId] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, selectedId, versionRef.current]);

  const usedAssetIds = useMemo(() => {
    const used = new Set<string>();
    if (!scene) return used;
    for (const e of Object.values(scene.data.entities)) {
      for (const c of e.components) {
        if (typeof c.data.modelAssetId === 'string') used.add(c.data.modelAssetId);
      }
    }
    return used;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, versionRef.current]);

  const engineStateForLogs = engineState;
  const version = versionRef.current;
  const effectiveQuality = settings.quality ?? recommended;

  const assetPanel = (
    <AssetsPanel
      t={t}
      assets={assetMetas}
      storage={assetStoreRef.current}
      importing={assetsBusy}
      error={assetError}
      message={assetMessage}
      usedIds={usedAssetIds}
      onImportFiles={(files) => void importFiles(files)}
      onAddModel={addModelToScene}
      onDeleteAsset={(a) => void deleteAsset(a)}
    />
  );

  const hierarchyPanel = scene ? (
    <HierarchyPanel
      t={t}
      scene={scene}
      version={version}
      selectedId={selectedId}
      onSelect={setSelectedBoth}
      onAdd={addEntityAction}
      onDuplicate={duplicateAction}
      onDelete={deleteAction}
    />
  ) : (
    <div className="flex h-full items-center justify-center p-4 text-center text-xs text-slate-500">{active ? t('noEntities') : t('noProjects')}</div>
  );

  const inspectorPanel = (
    <InspectorPanel
      t={t}
      scene={scene as Scene}
      entity={selectedEntity}
      selectedId={selectedId}
      onRename={(name) => {
        const id = selectedRef.current;
        if (id) applyMutation('Rename', (sc) => renameEntity(sc, id, name));
      }}
      onSetParent={(parentId) => {
        const id = selectedRef.current;
        if (!id) return;
        const sc = sceneRef.current;
        if (!sc) return;
        const check = reparentEntity(sceneDuplicateProbe(sc), id, parentId);
        if (!check.ok) {
          pushToast(check.error ?? 'Cannot change parent', 'warn');
          return;
        }
        applyMutation('Change parent', (s) => {
          const res = reparentEntity(s, id, parentId);
          if (!res.ok) pushToast(res.error ?? 'Cannot change parent', 'warn');
        });
      }}
      onDuplicate={() => selectedId && duplicateAction(selectedId)}
      onDelete={() => selectedId && deleteAction(selectedId)}
      onTransform={(field: TransformField, value: number, coalesceKey: string) => {
        const id = selectedRef.current;
        if (!id) return;
        applyMutation(
          'Transform',
          (sc) => {
            const e = sc.data.entities[id];
            if (!e) return;
            switch (field) {
              case 'posX':
                e.transform.position[0] = round3(value);
                break;
              case 'posY':
                e.transform.position[1] = round3(value);
                break;
              case 'posZ':
                e.transform.position[2] = round3(value);
                break;
              case 'rotY':
                e.transform.rotation = quatFromYawDeg(value);
                break;
              case 'scaleX':
                e.transform.scale[0] = round3(value);
                break;
              case 'scaleY':
                e.transform.scale[1] = round3(value);
                break;
              case 'scaleZ':
                e.transform.scale[2] = round3(value);
                break;
            }
          },
          { coalesceKey },
        );
      }}
      onMeshData={(key, value, coalesceKey) => {
        const id = selectedRef.current;
        if (!id) return;
        applyMutation(
          'Edit material',
          (sc) => {
            const comp = sc.data.entities[id]?.components.find((c) => c.type === 'mesh' || c.type === 'model');
            if (comp) comp.data[key] = value;
          },
          { coalesceKey },
        );
      }}
      onShapeChange={(shape) => {
        const id = selectedRef.current;
        if (!id) return;
        applyMutation('Change shape', (sc) => {
          const comp = sc.data.entities[id]?.components.find((c) => c.type === 'mesh');
          if (comp) comp.data.shape = shape;
        });
      }}
      onPhysicsChange={physicsHandler.change}
      onAddPhysics={physicsHandler.add}
      onRemovePhysics={physicsHandler.remove}
      onToggleEnabled={() => {
        const id = selectedRef.current;
        if (!id) return;
        applyMutation('Toggle entity', (sc) => {
          const e = sc.data.entities[id];
          if (e) e.enabled = !e.enabled;
        });
      }}
    />
  );

  const consolePanel = (
    <ConsolePanel
      t={t}
      logs={logs}
      rendererInfo={rendererInfo}
      engineState={engineStateForLogs}
      stats={stats}
      onClear={() => {
        logsClearAtRef.current = Date.now();
        setLogs([]);
      }}
      onExportReport={exportReport}
      onExportArchive={() => void exportArchive()}
    />
  );

  const scriptsPanel = <ScriptsPanel t={t} />;

  const tabs: Array<{ id: Tab; label: string; icon: LucideIcon }> = [
    { id: 'hierarchy', label: t('hierarchy'), icon: Layers },
    { id: 'inspector', label: t('inspector'), icon: SlidersHorizontal },
    { id: 'assets', label: t('assets'), icon: PackagePlus },
    { id: 'scripts', label: t('scripts'), icon: BookOpen },
    { id: 'console', label: t('console'), icon: Terminal },
  ];

  const renderMobileTab = () => {
    switch (tab) {
      case 'hierarchy':
        return hierarchyPanel;
      case 'inspector':
        return inspectorPanel;
      case 'assets':
        return assetPanel;
      case 'scripts':
        return scriptsPanel;
      case 'console':
        return consolePanel;
    }
  };

  const ModeIcon = gizmoMode === 'translate' ? Move : gizmoMode === 'rotate' ? RotateCw : Scaling;
  const modeLabel = gizmoMode === 'translate' ? t('move') : gizmoMode === 'rotate' ? t('rotate') : t('scaleMode');

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-[#040816] text-slate-100">
      {/* Top toolbar */}
      <header
        className="flex shrink-0 items-center gap-1.5 border-b border-white/10 bg-[#060d20]/95 px-2.5 pb-2 backdrop-blur"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <button
          onClick={() => {
            setProjectError(null);
            setProjectsOpen(true);
          }}
          className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-start active:scale-[0.98]"
          aria-label={t('projects')}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-violet-500 text-sm font-black text-slate-950">N</span>
          <span className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-300">NEXORA</span>
            <span className="flex items-center gap-1 text-xs font-semibold text-white">
              <span className="max-w-[92px] truncate sm:max-w-[180px]">{active?.manifest.name ?? t('projects')}</span>
              <ChevronDown size={12} className="shrink-0 text-slate-400" />
            </span>
          </span>
        </button>

        <div className="ms-1 hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.02] px-2 py-1 sm:flex" aria-live="polite">
          <span
            className={`h-2 w-2 rounded-full ${saveState === 'saved' ? 'bg-emerald-400' : saveState === 'saving' ? 'animate-pulse bg-amber-300' : 'bg-amber-400'}`}
            aria-hidden="true"
          />
          <span className="text-[11px] font-semibold text-slate-300">
            {saveState === 'saved' ? t('saved') : saveState === 'saving' ? t('saving') : t('unsaved')}
          </span>
        </div>

        <div className="flex-1" />

        <IconBtn label={`${t('undo')}${historyRef.current.undoLabel ? `: ${historyRef.current.undoLabel}` : ''}`} onClick={undo} disabled={!historyRef.current.canUndo || !scene}>
          <Undo2 size={17} />
        </IconBtn>
        <IconBtn label={`${t('redo')}${historyRef.current.redoLabel ? `: ${historyRef.current.redoLabel}` : ''}`} onClick={redo} disabled={!historyRef.current.canRedo || !scene}>
          <Redo2 size={17} />
        </IconBtn>
        <IconBtn label={t('save')} onClick={() => void saveActive()} disabled={!scene || saveState === 'saving'}>
          <Save size={17} />
        </IconBtn>
        <IconBtn label={t('settings')} onClick={() => setSettingsOpen(true)}>
          <Settings size={17} />
        </IconBtn>
        <button
          onClick={startPlay}
          disabled={!scene}
          className="ms-0.5 flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-br from-cyan-400 to-cyan-300 px-3 text-xs font-extrabold text-slate-950 shadow-[0_0_18px_rgba(34,211,238,0.35)] active:scale-95 disabled:opacity-40"
          aria-label={t('play')}
        >
          <Play size={15} fill="currentColor" /> <span className="hidden xs:inline sm:inline">{t('play')}</span>
        </button>
      </header>

      {fatalError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-rose-400/40 bg-rose-500/10 p-5 text-sm text-rose-100">{fatalError}</div>
          <p className="max-w-md text-xs text-slate-400">NEXORA needs WebGL 2. Try a modern browser or update Android System WebView.</p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[248px_minmax(0,1fr)_308px] lg:grid-cols-[264px_minmax(0,1fr)_328px]">
          {/* Desktop left: hierarchy */}
          <aside className="hidden min-h-0 flex-col border-e border-white/10 bg-[#050b1a] md:flex">{hierarchyPanel}</aside>

          {/* Center column */}
          <main className="flex min-h-0 min-w-0 flex-col">
            {/* Viewport */}
            <div className="relative h-[38dvh] min-h-[232px] max-h-[440px] w-full shrink-0 overflow-hidden md:h-auto md:max-h-none md:min-h-0 md:flex-1">
              <canvas ref={editorCanvasRef} className="absolute inset-0 h-full w-full touch-none" aria-label="3D scene viewport — drag to orbit, pinch to zoom, tap to select" />

              {/* Gradient vignette for legibility */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-slate-950/70 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/70 to-transparent" />

              {/* Top-left status */}
              <div className="pointer-events-none absolute start-2 top-2 flex max-w-[62%] flex-col gap-1">
                <div className="flex items-center gap-1.5 rounded-lg border border-cyan-400/25 bg-slate-950/70 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-200 backdrop-blur">
                  <span className={`h-1.5 w-1.5 rounded-full ${engineState === 'running' ? 'animate-pulse bg-emerald-400' : 'bg-amber-300'}`} />
                  {engineState} · {effectiveQuality.toUpperCase()}
                </div>
                {selectedEntity && (
                  <div className="truncate rounded-lg border border-white/10 bg-slate-950/65 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur">
                    {selectedEntity.name}
                  </div>
                )}
              </div>

              {/* Top-right: play */}
              <div className="absolute end-2 top-2 flex items-center gap-1.5">
                <span className="hidden rounded-lg border border-white/10 bg-slate-950/65 px-2 py-1 font-mono text-[10px] text-slate-400 backdrop-blur lg:inline">
                  {version > 0 ? `${version} ops` : 'ready'}
                </span>
                <button
                  onClick={startPlay}
                  disabled={!scene}
                  className="pointer-events-auto flex h-11 items-center gap-1.5 rounded-xl border border-cyan-300/60 bg-cyan-400/90 px-3.5 text-xs font-extrabold text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.45)] backdrop-blur active:scale-95 disabled:opacity-40"
                  aria-label={t('play')}
                >
                  <Play size={16} fill="currentColor" /> {t('play')}
                </button>
              </div>

              {/* Bottom-left stats */}
              <div className="pointer-events-none absolute bottom-2 start-2 rounded-lg border border-white/10 bg-slate-950/70 px-2 py-1.5 font-mono text-[10px] leading-tight text-slate-300 backdrop-blur">
                <div>
                  <span className="text-emerald-300">{stats?.fps ?? 0}</span> {t('fps')} · {stats?.frameMs ?? 0} ms
                </div>
                <div className="hidden sm:block">
                  {stats?.drawCalls ?? 0} calls · {(stats?.triangles ?? 0).toLocaleString()} tris
                </div>
              </div>

              {/* Bottom-right viewport tools */}
              <div className="absolute bottom-2 end-2 flex flex-col items-end gap-1.5">
                <div className="pointer-events-auto flex flex-col gap-1.5">
                  <ViewBtn
                    label={`${t('transformMode')}: ${modeLabel}`}
                    onClick={() => {
                      const order: TransformMode[] = ['translate', 'rotate', 'scale'];
                      setGizmoMode(order[(order.indexOf(gizmoMode) + 1) % order.length]);
                    }}
                  >
                    <ModeIcon size={16} />
                  </ViewBtn>
                  <ViewBtn label={`${t('snap')}: ${snap ? 'on' : 'off'}`} active={snap} onClick={() => setSnap((v) => !v)}>
                    <Magnet size={16} />
                  </ViewBtn>
                  <ViewBtn label={t('focus')} disabled={!selectedEntity} onClick={() => viewportRef.current?.focusSelected()}>
                    <Crosshair size={16} />
                  </ViewBtn>
                  <ViewBtn label={t('resetCamera')} onClick={() => viewportRef.current?.resetCamera()}>
                    <Video size={16} />
                  </ViewBtn>
                </div>
              </div>

              {contextLost && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/85 p-4 text-center text-sm text-amber-200">
                  {t('contextLost')}
                </div>
              )}
              {!scene && engineReady && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950/60 p-4 text-center backdrop-blur-sm">
                  <p className="text-sm text-slate-300">{t('noProjects')}</p>
                  <button onClick={() => setProjectsOpen(true)} className="h-11 rounded-xl bg-cyan-400 px-4 text-sm font-bold text-slate-950 active:scale-95">
                    {t('projects')}
                  </button>
                </div>
              )}
              {scene && !settings.onboardingDone && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/55 p-2 backdrop-blur-[2px]">
                  <div className="w-full max-w-sm rounded-2xl border border-cyan-400/30 bg-[#071026]/95 p-3.5 shadow-2xl">
                    <div className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-300">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-400/15">
                        <Play size={12} />
                      </span>
                      {t('guideTitle')}
                    </div>
                    <ol className="space-y-1 text-[11px] leading-relaxed text-slate-300">
                      <li>
                        <span className="me-1 font-mono text-cyan-300">01</span>
                        {t('guide1')}
                      </li>
                      <li>
                        <span className="me-1 font-mono text-cyan-300">02</span>
                        {t('guide2')}
                      </li>
                      <li>
                        <span className="me-1 font-mono text-cyan-300">03</span>
                        {t('guide3')}
                      </li>
                    </ol>
                    <button
                      onClick={() => updateSettings({ onboardingDone: true })}
                      className="mt-2.5 h-10 w-full rounded-xl bg-cyan-400 text-xs font-extrabold text-slate-950 active:scale-[0.98]"
                    >
                      {t('gotIt')}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile panel + bottom nav */}
            <div className="flex min-h-0 flex-1 flex-col border-t border-white/10 bg-[#050b1a] md:hidden">
              <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/5 px-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">{tabs.find((x) => x.id === tab)?.label}</span>
                <span className="flex items-center gap-1 text-[10px] text-slate-500">
                  <span className={`h-1.5 w-1.5 rounded-full ${saveState === 'saved' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  {saveState === 'saved' ? t('saved') : saveState === 'saving' ? t('saving') : t('unsaved')}
                </span>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">{renderMobileTab()}</div>
              <nav
                className="grid shrink-0 grid-cols-5 border-t border-white/10 bg-[#060d20]"
                style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
                aria-label="Editor panels"
              >
                {tabs.map((item) => {
                  const Icon = item.icon;
                  const isActive = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setTab(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[9px] font-semibold uppercase tracking-wide ${isActive ? 'text-cyan-300' : 'text-slate-500'}`}
                    >
                      <Icon size={18} />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Desktop bottom drawer */}
            <div className="hidden h-44 shrink-0 flex-col border-t border-white/10 bg-[#050b1a] md:flex lg:h-48">
              <div className="flex shrink-0 items-center gap-1 border-b border-white/5 px-2 py-1">
                {(
                  [
                    { id: 'console', label: t('console'), icon: Terminal },
                    { id: 'assets', label: t('assets'), icon: PackagePlus },
                    { id: 'scripts', label: t('scripts'), icon: BookOpen },
                  ] as Array<{ id: 'console' | 'assets' | 'scripts'; label: string; icon: LucideIcon }>
                ).map((d) => {
                  const Icon = d.icon;
                  const isActive = desktopDrawer === d.id;
                  return (
                    <button
                      key={d.id}
                      onClick={() => setDesktopDrawer(d.id)}
                      className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold ${isActive ? 'bg-cyan-400/15 text-cyan-200' : 'text-slate-400 hover:text-slate-200'}`}
                      aria-pressed={isActive}
                    >
                      <Icon size={13} /> {d.label}
                    </button>
                  );
                })}
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                {desktopDrawer === 'console' ? consolePanel : desktopDrawer === 'assets' ? assetPanel : scriptsPanel}
              </div>
            </div>
          </main>

          {/* Desktop right: inspector */}
          <aside className="hidden min-h-0 flex-col border-s border-white/10 bg-[#050b1a] md:flex">{inspectorPanel}</aside>
        </div>
      )}

      {/* Sheets */}
      <ProjectsSheet
        open={projectsOpen}
        t={t}
        projects={projects}
        activeId={active?.entry.projectId ?? null}
        busy={projectBusy}
        error={projectError}
        onClose={() => setProjectsOpen(false)}
        onOpenProject={(entry) => {
          void (async () => {
            setProjectError(null);
            const ok = await openProjectById(entry);
            if (ok) setProjectsOpen(false);
          })();
        }}
        onCreateProject={(name, template) => void createProject(name, template)}
        onDeleteProject={(entry) => void deleteProject(entry)}
        onImportArchive={(file) => void importArchive(file)}
        onExportArchive={() => void exportArchive()}
      />
      <SettingsSheet open={settingsOpen} t={t} settings={settings} recommended={recommended} onChange={updateSettings} onClose={() => setSettingsOpen(false)} />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed inset-x-0 z-[70] flex justify-center px-4 ${toast.kind === 'error' ? 'text-rose-100' : toast.kind === 'warn' ? 'text-amber-100' : 'text-cyan-50'}`}
          style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          role="status"
          aria-live="polite"
        >
          <div
            className={`pointer-events-none max-w-sm rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur ${
              toast.kind === 'error'
                ? 'border-rose-400/50 bg-rose-950/90'
                : toast.kind === 'warn'
                  ? 'border-amber-400/50 bg-amber-950/90'
                  : 'border-cyan-400/40 bg-slate-950/90'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Play mode layer */}
      {playMode && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#040816]">
          <div className="relative min-h-0 flex-1">
            <canvas ref={playCanvasRef} className="absolute inset-0 h-full w-full touch-none" aria-label="Play mode canvas" />
            {playSession && (
              <GameOverlay
                session={playSession}
                lang={settings.lang}
                leftHanded={settings.leftHanded}
                initialProfiler={settings.showProfiler}
                quality={effectiveQuality}
                onQualityChange={(q) => {
                  updateSettings({ quality: q });
                }}
                onExit={() => setPlayMode(false)}
              />
            )}
            {playLoading && !playSession && !playError && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950/80 text-sm text-cyan-200">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-300/30 border-t-cyan-300" />
                {t('loadingPlay')}
              </div>
            )}
            {playError && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/90 p-4">
                <div className="max-w-sm rounded-2xl border border-rose-400/40 bg-rose-950/40 p-5 text-center">
                  <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-rose-300">PLAY MODE</div>
                  <p className="mb-3 text-sm text-rose-100">{t('physicsUnavailable')}</p>
                  <p className="mb-4 break-words font-mono text-[10px] text-slate-400">{playError}</p>
                  <button onClick={() => setPlayMode(false)} className="h-11 rounded-xl bg-cyan-400 px-5 text-sm font-bold text-slate-950 active:scale-95">
                    {t('exitToEditor')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-200 active:scale-95 disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function ViewBtn({ label, onClick, active, disabled, children }: { label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`flex h-10 w-10 items-center justify-center rounded-xl border backdrop-blur active:scale-95 disabled:opacity-30 ${
        active ? 'border-cyan-300/70 bg-cyan-400/25 text-cyan-100' : 'border-white/15 bg-slate-950/70 text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

/** Lightweight structural copy used to validate a reparent before mutating the live scene. */
function sceneDuplicateProbe(sc: Scene): Scene {
  return restoreScene(snapshotScene(sc));
}

function kindForLoose(name: string, mimeType: string): AssetMeta['kind'] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.glb') || lower.endsWith('.gltf')) return 'model';
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'other';
}
