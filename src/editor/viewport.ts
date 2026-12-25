import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { Scene, SceneEntityData } from '@/engine';
import { TIER_SETTINGS, type QualityTier } from '@/engine';
import { disposeModel, fitModelToSize } from '@/engine';

export type ShapeName = 'box' | 'sphere' | 'torus' | 'octahedron' | 'cone';
export type TransformMode = 'translate' | 'rotate' | 'scale';

export interface LoadedModel {
  object: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

export interface ModelProvider {
  getModel(assetId: string): Promise<LoadedModel | null>;
}

export interface ViewportCallbacks {
  onSelect?: (entityId: string | null) => void;
  /** Fired continuously while the transform gizmo is dragging. */
  onEntityChanged?: (entityId: string, phase: 'start' | 'change' | 'end') => void;
  onContextLost?: (lost: boolean) => void;
}

export interface ViewportStats {
  fps: number;
  frameMs: number;
  p95FrameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  pixelRatio: number;
  adaptiveScale: number;
  width: number;
  height: number;
}

interface EntityRecord {
  root: THREE.Object3D;
  kind: 'primitive' | 'model' | 'empty';
  mesh?: THREE.Mesh;
  modelKey?: string;
  loading?: boolean;
  model?: THREE.Object3D;
  mixer?: THREE.AnimationMixer | null;
}

const TAP_MAX_MS = 350;
const TAP_MAX_PX = 9;

function geometryFor(shape: string): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere':
      return new THREE.SphereGeometry(0.65, 32, 32);
    case 'torus':
      return new THREE.TorusGeometry(0.55, 0.22, 24, 72);
    case 'octahedron':
      return new THREE.OctahedronGeometry(0.75, 0);
    case 'cone':
      return new THREE.ConeGeometry(0.6, 1.25, 32);
    case 'box':
    default:
      return new THREE.BoxGeometry(0.95, 0.95, 0.95);
  }
}

function num(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Touch-first Three.js viewport (Phase 3/4): orbit/pan/zoom camera, transform
 * gizmo, tap selection, environment helpers, PBR preview, glTF model preview,
 * quality tiers, adaptive resolution, stats and context-loss handling.
 */
export class ViewportRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 160);
  private readonly orbit: OrbitControls;
  private readonly gizmo: TransformControls;
  private readonly world = new THREE.Group();
  private readonly floor: THREE.Mesh;
  private readonly grid: THREE.GridHelper;
  private readonly ringA: THREE.Mesh;
  private readonly ringB: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly records = new Map<string, EntityRecord>();
  private activeScene: Scene | null = null;
  private selectedId: string | null = null;
  private selectionBox: THREE.BoxHelper | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private resizeTarget: HTMLElement | null = null;
  private quality: QualityTier;
  private settings = TIER_SETTINGS.balanced;
  private adaptiveScale = 1;
  private frameCount = 0;
  private frameMsEma = 16.7;
  private frameTimes: number[] = [];
  private lastFrameStamp = 0;
  private fps = 0;
  private fpsFrames = 0;
  private fpsStamp = 0;
  private contextLost = false;
  private disposed = false;
  private pendingModelLoads = 0;
  private raycaster = new THREE.Raycaster();
  private pointerDown: { x: number; y: number; t: number; id: number } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: ViewportCallbacks = {},
    private readonly modelProvider?: ModelProvider,
    quality: QualityTier = 'balanced',
  ) {
    this.quality = quality;
    this.settings = TIER_SETTINGS[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.settings.antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera.position.set(0, 3.1, 7.6);

    this.scene.background = new THREE.Color(0x040816);
    this.scene.fog = new THREE.FogExp2(0x040816, 0.04);

    // --- Environment ---
    this.floor = new THREE.Mesh(
      new THREE.CircleGeometry(24, 72),
      new THREE.MeshStandardMaterial({ color: 0x070d20, metalness: 0.85, roughness: 0.4 }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -1.62;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.grid = new THREE.GridHelper(40, 40, 0x22d3ee, 0x1d2b55);
    this.grid.position.y = -1.6;
    const gridMat = this.grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.38;
    this.scene.add(this.grid);

    this.ringA = new THREE.Mesh(
      new THREE.TorusGeometry(4.3, 0.025, 8, 140),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 }),
    );
    this.ringA.rotation.x = -Math.PI / 2;
    this.ringA.position.y = -1.56;
    this.scene.add(this.ringA);

    this.ringB = new THREE.Mesh(
      new THREE.TorusGeometry(2.5, 0.02, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.7 }),
    );
    this.ringB.rotation.x = -Math.PI / 2;
    this.ringB.position.y = -1.56;
    this.scene.add(this.ringB);

    const starPositions = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      const radius = 18 + Math.random() * 22;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.abs(radius * Math.cos(phi)) * 0.8;
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.09, transparent: true, opacity: 0.85 }));
    this.scene.add(this.stars);

    this.scene.add(new THREE.AmbientLight(0x3b4a80, 1.3));
    const cyanLight = new THREE.PointLight(0x22d3ee, 140, 30);
    cyanLight.position.set(-4, 3.5, 3);
    this.scene.add(cyanLight);
    const pinkLight = new THREE.PointLight(0xf472b6, 110, 26);
    pinkLight.position.set(4.5, 2.2, -2);
    this.scene.add(pinkLight);
    this.dirLight = new THREE.DirectionalLight(0xdbe4ff, 1.6);
    this.dirLight.position.set(4, 8, 4);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.camera.left = -8;
    this.dirLight.shadow.camera.right = 8;
    this.dirLight.shadow.camera.top = 8;
    this.dirLight.shadow.camera.bottom = -8;
    this.dirLight.shadow.camera.far = 30;
    this.scene.add(this.dirLight);
    this.scene.add(this.world);

    // --- Camera controls ---
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.target.set(0, 0.2, 0);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.09;
    this.orbit.minDistance = 2.2;
    this.orbit.maxDistance = 24;
    this.orbit.maxPolarAngle = Math.PI * 0.495;
    this.orbit.screenSpacePanning = true;
    this.orbit.update();

    this.gizmo = new TransformControls(this.camera, canvas);
    this.gizmo.setSize(0.85);
    this.gizmo.addEventListener('dragging-changed', (event) => {
      const dragging = (event as unknown as { value: boolean }).value;
      this.orbit.enabled = !dragging;
      if (!dragging && this.selectedId) this.callbacks.onEntityChanged?.(this.selectedId, 'end');
    });
    this.gizmo.addEventListener('objectChange', () => {
      const obj = this.gizmo.object;
      const id = this.selectedId;
      if (!obj || !id || !this.activeScene) return;
      const entity = this.activeScene.data.entities[id];
      if (!entity) return;
      const worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);
      entity.transform.position = [round3(worldPos.x), round3(worldPos.y), round3(worldPos.z)];
      const q = obj.quaternion;
      entity.transform.rotation = [q.x, q.y, q.z, q.w];
      entity.transform.scale = [round3(obj.scale.x), round3(obj.scale.y), round3(obj.scale.z)];
      this.callbacks.onEntityChanged?.(id, 'change');
    });
    this.gizmo.addEventListener('mouseDown', () => {
      if (this.selectedId) this.callbacks.onEntityChanged?.(this.selectedId, 'start');
    });
    this.scene.add(this.gizmo.getHelper());

    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);

    this.applyQualitySettings();
  }

  // --- Quality / sizing ---
  setQuality(tier: QualityTier): void {
    this.quality = tier;
    this.settings = TIER_SETTINGS[tier];
    this.adaptiveScale = 1;
    this.applyQualitySettings();
    this.resize();
  }

  getQuality(): QualityTier {
    return this.quality;
  }

  private applyQualitySettings(): void {
    const s = this.settings;
    this.scene.fog = s.fog ? new THREE.FogExp2(0x040816, 0.04) : null;
    this.renderer.shadowMap.enabled = s.shadows;
    this.dirLight.castShadow = s.shadows;
    this.dirLight.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
    if (this.dirLight.shadow.map) {
      this.dirLight.shadow.map.dispose();
      this.dirLight.shadow.map = null;
    }
    this.stars.visible = true;
    (this.stars.geometry as THREE.BufferGeometry).setDrawRange(0, Math.min(420, Math.max(60, s.maxParticles)));
    this.applyEffectivePixelRatio();
  }

  private applyEffectivePixelRatio(): void {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const cap = Math.min(dpr, this.settings.maxPixelRatio) * this.settings.pixelRatioScale * this.adaptiveScale;
    this.renderer.setPixelRatio(Math.max(0.5, Math.min(cap, 2)));
  }

  observe(target: HTMLElement | null): void {
    this.resizeTarget = target ?? this.canvas.parentElement;
    if (!this.resizeTarget) return;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.resizeTarget);
    window.addEventListener('orientationchange', this.resize);
    this.resize();
  }

  resize = (): void => {
    if (this.disposed) return;
    const el = this.resizeTarget;
    if (!el) return;
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderOnce();
  };

  // --- Pointer selection ---
  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDown = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
  };

  private onPointerUp = (e: PointerEvent): void => {
    const down = this.pointerDown;
    this.pointerDown = null;
    if (!down || down.id !== e.pointerId) return;
    if (this.gizmo.dragging || this.contextLost) return;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (dist > TAP_MAX_PX || Date.now() - down.t > TAP_MAX_MS) return;
    if (this.pendingModelLoads > 0) {
      /* allow tap while loading */
    }
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const roots: THREE.Object3D[] = [];
    for (const rec of this.records.values()) roots.push(rec.root);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) {
      this.callbacks.onSelect?.(null);
      return;
    }
    let obj: THREE.Object3D | null = hits[0].object;
    let found: string | null = null;
    while (obj) {
      for (const [id, rec] of this.records) {
        if (rec.root === obj) {
          found = id;
          break;
        }
      }
      if (found) break;
      obj = obj.parent;
    }
    this.callbacks.onSelect?.(found);
  };

  // --- Scene synchronisation ---
  sync(scene: Scene | null, selectedId: string | null = null): void {
    if (this.disposed) return;
    this.activeScene = scene;
    this.selectedId = selectedId;
    const seen = new Set<string>();
    if (scene) {
      for (const entity of Object.values(scene.data.entities)) {
        const comp = entity.components.find((c) => (c.type === 'mesh' || c.type === 'model') && c.enabled);
        const modelAssetId = comp && typeof comp.data.modelAssetId === 'string' && comp.data.modelAssetId ? comp.data.modelAssetId : null;
        if (!comp) {
          // Empty/group entity: no drawable, but keep record so hierarchy selection can still attach a gizmo.
          if (selectedId === entity.id) {
            let rec = this.records.get(entity.id);
            if (!rec) {
              rec = { root: new THREE.Group(), kind: 'empty' };
              this.world.add(rec.root);
              this.records.set(entity.id, rec);
            }
            this.applyTransform(entity, rec.root);
            seen.add(entity.id);
          }
          continue;
        }
        let rec = this.records.get(entity.id);
        if (modelAssetId) {
          if (!rec || rec.kind !== 'model') {
            if (rec) this.removeRecord(entity.id);
            const root = new THREE.Group();
            this.world.add(root);
            rec = { root, kind: 'model', modelKey: modelAssetId };
            this.records.set(entity.id, rec);
            this.startModelLoad(entity.id, modelAssetId);
          } else if (rec.modelKey !== modelAssetId) {
            this.removeRecord(entity.id);
            continue;
          }
        } else {
          const shape = String(comp.data.shape ?? 'box');
          if (!rec || rec.kind !== 'primitive' || rec.modelKey !== `prim:${shape}` || !rec.mesh) {
            if (rec) this.removeRecord(entity.id);
            const material = new THREE.MeshStandardMaterial();
            const mesh = new THREE.Mesh(geometryFor(shape), material);
            mesh.castShadow = this.settings.shadows;
            mesh.receiveShadow = this.settings.shadows;
            this.world.add(mesh);
            rec = { root: mesh, kind: 'primitive', mesh, modelKey: `prim:${shape}` };
            this.records.set(entity.id, rec);
          }
          this.applyMaterial(rec.mesh!, comp.data);
        }
        rec.root.visible = entity.enabled;
        this.applyTransform(entity, rec.root);
        seen.add(entity.id);
      }
    }
    for (const id of [...this.records.keys()]) {
      if (!seen.has(id)) this.removeRecord(id);
    }
    this.updateGizmoAttachment();
    this.updateSelectionBox();
    this.renderOnce();
  }

  private applyMaterial(mesh: THREE.Mesh, data: Record<string, unknown>): void {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat || !mat.isMeshStandardMaterial) return;
    const c = new THREE.Color(String(data.color ?? '#22d3ee'));
    mat.color.copy(c);
    mat.emissive.copy(c);
    mat.emissiveIntensity = num(data.emissiveIntensity, 0.5);
    mat.metalness = num(data.metalness, 0.55);
    mat.roughness = num(data.roughness, 0.25);
    mat.wireframe = data.wireframe === true;
    const opacity = Math.max(0.05, Math.min(1, num(data.opacity, 1)));
    mat.opacity = opacity;
    mat.transparent = opacity < 1;
    const side = data.doubleSided === true ? THREE.DoubleSide : THREE.FrontSide;
    if (mat.side !== side) mat.side = side;
  }

  private applyTransform(entity: SceneEntityData, object: THREE.Object3D): void {
    const [px, py, pz] = entity.transform.position;
    const [rx, ry, rz, rw] = entity.transform.rotation;
    const [sx, sy, sz] = entity.transform.scale;
    object.position.set(px, py, pz);
    object.quaternion.set(rx, ry, rz, rw);
    object.scale.set(sx, sy, sz);
    object.visible = entity.enabled;
  }

  private startModelLoad(entityId: string, assetId: string): void {
    const rec = this.records.get(entityId);
    if (!rec || rec.loading || !this.modelProvider) return;
    rec.loading = true;
    this.pendingModelLoads++;
    this.modelProvider
      .getModel(assetId)
      .then((loaded) => {
        this.pendingModelLoads = Math.max(0, this.pendingModelLoads - 1);
        if (this.disposed) {
          if (loaded) disposeModel(loaded.object);
          return;
        }
        const current = this.records.get(entityId);
        if (!current || current.kind !== 'model' || current.modelKey !== assetId) {
          if (loaded) disposeModel(loaded.object);
          return;
        }
        current.loading = false;
        if (!loaded) return;
        const model = loaded.object;
        fitModelToSize(model, 1.5);
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = this.settings.shadows;
            mesh.receiveShadow = this.settings.shadows;
          }
        });
        current.root.add(model);
        current.model = model;
        if (loaded.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          const action = mixer.clipAction(loaded.animations[0]);
          action.play();
          current.mixer = mixer;
        }
        if (this.activeScene) {
          const entity = this.activeScene.data.entities[entityId];
          if (entity) this.applyTransform(entity, current.root);
        }
        this.renderOnce();
      })
      .catch(() => {
        this.pendingModelLoads = Math.max(0, this.pendingModelLoads - 1);
        const current = this.records.get(entityId);
        if (current) current.loading = false;
        // Show a magenta placeholder box if the asset is missing/corrupt.
        if (current && current.kind === 'model') {
          const placeholder = new THREE.Mesh(
            new THREE.BoxGeometry(0.8, 0.8, 0.8),
            new THREE.MeshStandardMaterial({ color: 0xf472b6, wireframe: true }),
          );
          current.root.add(placeholder);
        }
      });
  }

  private removeRecord(entityId: string): void {
    const rec = this.records.get(entityId);
    if (!rec) return;
    if (this.gizmo.object === rec.root) this.gizmo.detach();
    this.world.remove(rec.root);
    if (rec.kind === 'primitive' && rec.mesh) {
      rec.mesh.geometry.dispose();
      (rec.mesh.material as THREE.Material).dispose();
    } else if (rec.kind === 'model') {
      if (rec.model) disposeModel(rec.model);
      else if (rec.root.children.length > 0) rec.root.children.forEach((c) => disposeModel(c));
      rec.mixer?.stopAllAction();
    }
    this.records.delete(entityId);
  }

  private updateGizmoAttachment(): void {
    if (this.gizmo.dragging) return;
    if (!this.selectedId) {
      this.gizmo.detach();
      return;
    }
    const rec = this.records.get(this.selectedId);
    if (!rec) {
      this.gizmo.detach();
      return;
    }
    if (this.gizmo.object !== rec.root) this.gizmo.attach(rec.root);
  }

  private updateSelectionBox(): void {
    const rec = this.selectedId ? this.records.get(this.selectedId) : null;
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
      this.selectionBox.geometry.dispose();
      (this.selectionBox.material as THREE.Material).dispose();
      this.selectionBox = null;
    }
    if (!rec) return;
    try {
      const box = new THREE.BoxHelper(rec.root, 0x22d3ee);
      (box.material as THREE.LineBasicMaterial).depthTest = false;
      (box.material as THREE.LineBasicMaterial).transparent = true;
      box.renderOrder = 5;
      this.scene.add(box);
      this.selectionBox = box;
    } catch {
      /* BoxHelper ignores empty groups */
    }
  }

  // --- Gizmo / camera helpers ---
  setTransformMode(mode: TransformMode, snap: boolean): void {
    this.gizmo.setMode(mode);
    this.gizmo.setTranslationSnap(snap ? 0.5 : null);
    this.gizmo.setRotationSnap(snap ? Math.PI / 12 : null);
    this.gizmo.setScaleSnap(snap ? 0.25 : null);
  }

  setGizmoEnabled(enabled: boolean): void {
    this.gizmo.enabled = enabled;
    this.gizmo.getHelper().visible = enabled && !!this.gizmo.object;
  }

  focusSelected(): void {
    const rec = this.selectedId ? this.records.get(this.selectedId) : null;
    if (!rec) return;
    const target = new THREE.Vector3();
    rec.root.getWorldPosition(target);
    this.orbit.target.copy(target);
    const offset = this.camera.position.clone().sub(target);
    const dist = Math.min(Math.max(offset.length(), 3.2), 7);
    this.camera.position.copy(target).add(offset.normalize().multiplyScalar(dist));
    this.orbit.update();
    this.renderOnce();
  }

  resetCamera(): void {
    this.orbit.target.set(0, 0.2, 0);
    this.camera.position.set(0, 3.1, 7.6);
    this.orbit.update();
    this.renderOnce();
  }

  getCameraState(): { position: [number, number, number]; target: [number, number, number] } {
    return {
      position: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      target: [this.orbit.target.x, this.orbit.target.y, this.orbit.target.z],
    };
  }

  // --- Context loss ---
  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost?.(true);
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onContextLost?.(false);
    for (const rec of this.records.values()) {
      if (rec.kind === 'primitive' && rec.mesh) {
        const mat = rec.mesh.material as THREE.MeshStandardMaterial;
        mat.needsUpdate = true;
      }
    }
    this.renderOnce();
  };

  // --- Frame ---
  frame(simTime: number, selectedId?: string | null): void {
    if (this.disposed) return;
    if (selectedId !== undefined && selectedId !== this.selectedId) {
      this.selectedId = selectedId;
      this.updateGizmoAttachment();
      this.updateSelectionBox();
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.lastFrameStamp > 0) {
      const dtMs = Math.max(0.1, Math.min(200, now - this.lastFrameStamp));
      this.frameMsEma = this.frameMsEma * 0.9 + dtMs * 0.1;
      this.frameTimes.push(dtMs);
      if (this.frameTimes.length > 120) this.frameTimes.shift();
      // Adaptive resolution with hysteresis (only for tiers that allow it).
      if (this.settings.adaptiveResolution && this.lastFrameStamp > 0) {
        this.frameCount++;
        if (this.frameCount % 90 === 0 && simTime > 1.2) {
          if (this.frameMsEma > 28 && this.adaptiveScale > 0.55) {
            this.adaptiveScale = Math.max(0.55, this.adaptiveScale - 0.12);
            this.applyEffectivePixelRatio();
            this.resize();
          } else if (this.frameMsEma < 15.5 && this.adaptiveScale < 1) {
            this.adaptiveScale = Math.min(1, this.adaptiveScale + 0.06);
            this.applyEffectivePixelRatio();
            this.resize();
          }
        }
      }
    }
    this.lastFrameStamp = now;
    if (!this.fpsStamp) this.fpsStamp = now;
    this.fpsFrames++;
    if (now - this.fpsStamp >= 500) {
      this.fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsStamp));
      this.fpsFrames = 0;
      this.fpsStamp = now;
    }

    if (this.activeScene) {
      const rot = new THREE.Quaternion();
      const euler = new THREE.Euler();
      for (const entity of Object.values(this.activeScene.data.entities)) {
        const rec = this.records.get(entity.id);
        if (!rec) continue;
        if (rec.root === this.gizmo.object && this.gizmo.dragging) {
          /* gizmo owns transform while dragging */
        } else {
          this.applyTransform(entity, rec.root);
        }
        const comp = entity.components.find((c) => c.type === 'mesh' || c.type === 'model');
        const spin = num(comp?.data.spin, 0);
        if (spin !== 0 && rec.kind === 'primitive' && !(rec.root === this.gizmo.object && this.gizmo.dragging)) {
          euler.set(0.38 * spin * simTime, spin * simTime, 0.18 * spin * simTime);
          rot.setFromEuler(euler);
          rec.root.quaternion.copy(rot);
          entity.transform.rotation = [rot.x, rot.y, rot.z, rot.w];
        }
      }
    }
    // Imported animation clips advance in real time; cap delta to avoid jumps after resume.
    const animDt = Math.min(0.05, this.frameMsEma / 1000);
    for (const rec of this.records.values()) rec.mixer?.update(animDt);

    this.ringA.rotation.z = simTime * 0.05;
    this.ringB.rotation.z = -simTime * 0.08;
    this.stars.rotation.y = simTime * 0.004;
    this.orbit.update();
    if (this.selectionBox) this.selectionBox.update();
    this.renderer.render(this.scene, this.camera);
  }

  renderOnce(): void {
    if (this.disposed || this.contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  getStats(): ViewportStats {
    const frames = [...this.frameTimes].sort((a, b) => a - b);
    const p95 = frames.length > 0 ? frames[Math.min(frames.length - 1, Math.floor(frames.length * 0.95))] : 0;
    return {
      fps: this.fps,
      frameMs: Math.round(this.frameMsEma * 10) / 10,
      p95FrameMs: Math.round(p95 * 10) / 10,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      pixelRatio: Math.round(this.renderer.getPixelRatio() * 100) / 100,
      adaptiveScale: Math.round(this.adaptiveScale * 100) / 100,
      width: this.canvas.clientWidth,
      height: this.canvas.clientHeight,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver?.disconnect();
    window.removeEventListener('orientationchange', this.resize);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.gizmo.detach();
    this.gizmo.dispose();
    this.orbit.dispose();
    for (const id of [...this.records.keys()]) this.removeRecord(id);
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
      this.selectionBox.geometry.dispose();
      (this.selectionBox.material as THREE.Material).dispose();
    }
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose?.();
    });
    this.renderer.dispose();
  }
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
