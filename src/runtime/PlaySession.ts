import * as THREE from 'three';
import {
  AudioSystem,
  createRapierWorld,
  DEFAULT_INPUT_BINDINGS,
  Engine,
  InputManager,
  NavigationGrid,
  ScriptSystem,
  TIER_SETTINGS,
  disposeModel,
  type NexoraScript,
  type PhysicsWorld,
  type QualityTier,
  type RapierPhysicsWorld,
  type Scene,
  type ScriptContext,
  type ScriptEntityHandle,
  type ScriptUiApi,
  type Vec3,
} from '@/engine';
import type { ModelProvider } from '@/editor/viewport';
import { createPlayerScript, createSentryScript } from '@/samples/scripts';

export type PlayStatus = 'loading' | 'running' | 'paused' | 'gameover' | 'victory';

export interface PlayMetrics {
  fps: number;
  frameMs: number;
  p95FrameMs: number;
  physicsMs: number;
  scriptUpdateMs: number;
  scriptFixedMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  jsHeapMB: number | null;
  pixelRatio: number;
  quality: QualityTier;
}

export interface PlayHud {
  status: PlayStatus;
  score: number;
  coinsTotal: number;
  health: number;
  sentryState: string;
  metrics: PlayMetrics;
}

export interface PlaySessionOptions {
  canvas: HTMLCanvasElement;
  scene: Scene;
  quality?: QualityTier;
  modelProvider?: ModelProvider;
  onHud?: (hud: PlayHud) => void;
  onLog?: (message: string, level?: 'info' | 'warn' | 'error') => void;
}

interface DynamicLink {
  mesh: THREE.Object3D;
  bodyId: string;
}

interface Coin {
  index: number;
  mesh: THREE.Object3D;
  position: [number, number, number];
  collected: boolean;
}

interface ModelBinding {
  object: THREE.Object3D;
  spin: number;
  baseRotation: [number, number, number];
}

const FIXED_STEP = 1 / 60;
const ARENA_HALF = 8;
const FLOOR_TOP = -1.5;

function geometryFor(shape: string): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere':
      return new THREE.SphereGeometry(0.65, 28, 28);
    case 'torus':
      return new THREE.TorusGeometry(0.55, 0.22, 20, 60);
    case 'octahedron':
      return new THREE.OctahedronGeometry(0.75, 0);
    case 'cone':
      return new THREE.ConeGeometry(0.6, 1.25, 28);
    case 'box':
    default:
      return new THREE.BoxGeometry(0.95, 0.95, 0.95);
  }
}

function makeMaterial(color: string, data: Record<string, unknown> = {}): THREE.MeshStandardMaterial {
  const c = new THREE.Color(color);
  return new THREE.MeshStandardMaterial({
    color: c,
    emissive: c,
    emissiveIntensity: typeof data.emissiveIntensity === 'number' ? data.emissiveIntensity : 0.45,
    metalness: typeof data.metalness === 'number' ? data.metalness : 0.5,
    roughness: typeof data.roughness === 'number' ? data.roughness : 0.3,
    wireframe: data.wireframe === true,
    transparent: typeof data.opacity === 'number' && data.opacity < 1,
    opacity: typeof data.opacity === 'number' ? data.opacity : 1,
    side: data.doubleSided === true ? THREE.DoubleSide : THREE.FrontSide,
  });
}

/**
 * Play mode runtime (runtime bundle — no editor UI dependency). Owns an
 * Engine loop, Rapier physics, input, audio, scripts, navigation/AI, camera
 * and the Three.js renderer for the playable demo arena.
 */
export class PlaySession {
  readonly input: InputManager;
  readonly audio: AudioSystem;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 140);
  private readonly engine: Engine;
  private physics: RapierPhysicsWorld | null = null;
  private scripts: ScriptSystem | null = null;
  private readonly grid: NavigationGrid;
  private readonly actorGroup = new THREE.Group();
  private readonly dynamicLinks: DynamicLink[] = [];
  private readonly coins: Coin[] = [];
  private readonly modelBindings: ModelBinding[] = [];
  private readonly tempObjects: THREE.Object3D[] = [];
  private playerMesh: THREE.Mesh | null = null;
  private sentryMesh: THREE.Group | null = null;
  private dirLight: THREE.DirectionalLight | null = null;
  private stars: THREE.Points | null = null;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private statusValue: PlayStatus = 'loading';
  private score = 0;
  private health = 100;
  private coinsTotal = 0;
  private invulnerable = 0;
  private accumulator = 0;
  private elapsed = 0;
  private cameraYaw = 0;
  private cameraPitch = 0.42;
  private qualityValue: QualityTier;
  private frameTimes: number[] = [];
  private frameMsEma = 16.7;
  private physicsMsEma = 0;
  private fpsFrames = 0;
  private fpsStamp = 0;
  private fps = 0;
  private lastTickStamp = 0;
  private sentryStateName = 'patrol';
  private unsubCollision: (() => void) | null = null;
  private modelGroupByEntity = new Map<string, THREE.Object3D>();
  private modelProvider?: ModelProvider;
  private onLog: PlaySessionOptions['onLog'];

  private constructor(private readonly opts: PlaySessionOptions) {
    this.input = new InputManager({ bindings: DEFAULT_INPUT_BINDINGS });
    this.audio = new AudioSystem();
    this.modelProvider = opts.modelProvider;
    this.onLog = opts.onLog;
    this.qualityValue = opts.quality ?? 'balanced';

    this.renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.grid = new NavigationGrid(16, 16, [], { cellSize: 1, originX: -ARENA_HALF, originZ: -ARENA_HALF });

    this.engine = Engine.create(
      { fixedStep: FIXED_STEP, maxDelta: 0.1, pauseOnHidden: false, logLevel: 'warn' },
      {
        onTick: (delta) => this.tick(delta),
      },
    );
  }

  static async create(opts: PlaySessionOptions): Promise<PlaySession> {
    const session = new PlaySession(opts);
    await session.init(opts.scene);
    return session;
  }

  // --- Lifecycle ---
  private async init(sceneData: Scene): Promise<void> {
    this.buildEnvironment();
    this.input.attach(window);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    if (this.opts.canvas.parentElement) this.resizeObserver.observe(this.opts.canvas.parentElement);
    window.addEventListener('orientationchange', this.resize);
    this.resize();

    try {
      this.physics = await createRapierWorld([0, -19.6, 0]);
    } catch (err) {
      this.statusValue = 'loading';
      throw new Error(`Physics init failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    this.scripts = new ScriptSystem();
    this.buildArena(sceneData);
    this.unsubCollision = this.physics.onCollision((event) => this.onCollisionEvent(event.a, event.b, event.started));
    this.applyQualityVisuals();
    this.statusValue = 'running';
    this.engine.start();
  }

  start(): void {
    /* engine loop starts in init; kept for symmetry with the documented API */
  }

  pause(): void {
    if (this.statusValue !== 'running') return;
    this.statusValue = 'paused';
    this.engine.pause();
    this.audio.suspend();
  }

  resume(): void {
    if (this.statusValue !== 'paused') return;
    this.statusValue = 'running';
    this.engine.resume();
    this.audio.resume();
  }

  async restart(): Promise<void> {
    if (!this.physics || !this.scripts) return;
    if (this.statusValue === 'paused' || this.statusValue === 'gameover' || this.statusValue === 'victory') {
      if (this.engine.state === 'paused') this.engine.resume();
    }
    this.engine.pause();
    this.statusValue = 'loading';
    this.scripts.destroy();
    for (const link of this.dynamicLinks.splice(0)) {
      this.physics.removeBody(link.bodyId);
      link.mesh.removeFromParent();
    }
    for (const coin of this.coins.splice(0)) {
      if (this.physics.hasBody(`coin-${coin.index}`)) this.physics.removeBody(`coin-${coin.index}`);
      coin.mesh.removeFromParent();
    }
    for (const binding of this.modelBindings.splice(0)) binding.object.removeFromParent();
    this.sentryMesh?.removeFromParent();
    this.modelGroupByEntity.clear();
    for (const id of ['player', 'sentry']) if (this.physics.hasBody(id)) this.physics.removeBody(id);
    this.score = 0;
    this.health = 100;
    this.invulnerable = 0;
    this.elapsed = 0;
    this.accumulator = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.42;
    this.buildArena(this.opts.scene);
    this.statusValue = 'running';
    this.engine.resume();
    this.audio.resume();
  }

  setQuality(tier: QualityTier): void {
    this.qualityValue = tier;
    this.applyQualityVisuals();
    this.resize();
  }

  private applyQualityVisuals(): void {
    const s = TIER_SETTINGS[this.qualityValue];
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.renderer.setPixelRatio(Math.min(dpr, s.maxPixelRatio) * s.pixelRatioScale);
    this.renderer.shadowMap.enabled = s.shadows;
    if (this.dirLight) {
      this.dirLight.castShadow = s.shadows;
      this.dirLight.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
      if (this.dirLight.shadow.map) {
        this.dirLight.shadow.map.dispose();
        this.dirLight.shadow.map = null;
      }
    }
    this.scene.fog = s.fog ? new THREE.FogExp2(0x040816, 0.028) : null;
    if (this.stars) this.stars.visible = s.maxParticles > 0;
    this.renderer.render(this.scene, this.camera);
  }

  unlockAudio(): void {
    void this.audio.unlock();
  }

  resize = (): void => {
    if (this.disposed) return;
    const parent = this.opts.canvas.parentElement;
    const w = Math.max(1, parent?.clientWidth ?? this.opts.canvas.clientWidth ?? 1);
    const h = Math.max(1, parent?.clientHeight ?? this.opts.canvas.clientHeight ?? 1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  addCameraOrbit(dxPx: number, dyPx: number): void {
    this.cameraYaw -= dxPx * 0.006;
    this.cameraPitch = Math.max(0.16, Math.min(1.15, this.cameraPitch + dyPx * 0.004));
  }

  // --- World construction ---
  private buildEnvironment(): void {
    this.scene.background = new THREE.Color(0x040816);
    this.scene.fog = new THREE.FogExp2(0x040816, 0.028);

    // Ground of the arena (top surface at FLOOR_TOP).
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_HALF * 2, 0.4, ARENA_HALF * 2),
      new THREE.MeshStandardMaterial({ color: 0x070d20, metalness: 0.82, roughness: 0.38 }),
    );
    ground.position.y = FLOOR_TOP - 0.2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const grid = new THREE.GridHelper(ARENA_HALF * 2, 16, 0x22d3ee, 0x1d2b55);
    grid.position.y = FLOOR_TOP + 0.01;
    const gm = grid.material as THREE.Material;
    gm.transparent = true;
    gm.opacity = 0.42;
    this.scene.add(grid);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.6, 0.03, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.6 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = FLOOR_TOP + 0.02;
    this.scene.add(ring);

    // Glowing arena walls (visual + matching static physics bodies).
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0e1a3d,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.35,
      metalness: 0.4,
      roughness: 0.35,
      transparent: true,
      opacity: 0.72,
    });
    const wallDefs: Array<{ pos: [number, number, number]; size: [number, number, number] }> = [
      { pos: [0, -0.25, -ARENA_HALF], size: [ARENA_HALF * 2, 2.5, 0.25] },
      { pos: [0, -0.25, ARENA_HALF], size: [ARENA_HALF * 2, 2.5, 0.25] },
      { pos: [-ARENA_HALF, -0.25, 0], size: [0.25, 2.5, ARENA_HALF * 2] },
      { pos: [ARENA_HALF, -0.25, 0], size: [0.25, 2.5, ARENA_HALF * 2] },
    ];
    this.arenaWallDefs = wallDefs;
    for (const w of wallDefs) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.size[0], w.size[1], w.size[2]), wallMat.clone());
      mesh.position.set(w.pos[0], w.pos[1], w.pos[2]);
      this.scene.add(mesh);
    }

    const starPositions = new Float32Array(300 * 3);
    for (let i = 0; i < 300; i++) {
      const radius = 22 + Math.random() * 26;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.abs(radius * Math.cos(phi)) * 0.8;
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.1, transparent: true, opacity: 0.85 }));
    this.scene.add(this.stars);

    this.scene.add(new THREE.AmbientLight(0x3b4a80, 1.5));
    this.scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x0a1024, 0.8));
    const cyan = new THREE.PointLight(0x22d3ee, 140, 30);
    cyan.position.set(-4, 3.5, 3);
    this.scene.add(cyan);
    const pink = new THREE.PointLight(0xf472b6, 110, 26);
    pink.position.set(4.5, 2.2, -2);
    this.scene.add(pink);
    this.dirLight = new THREE.DirectionalLight(0xdbe4ff, 1.5);
    this.dirLight.position.set(5, 9, 5);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.camera.left = -9;
    this.dirLight.shadow.camera.right = 9;
    this.dirLight.shadow.camera.top = 9;
    this.dirLight.shadow.camera.bottom = -9;
    this.dirLight.shadow.camera.far = 32;
    this.scene.add(this.dirLight);

    this.scene.add(this.actorGroup);
    this.scene.add(new THREE.AxesHelper(0)); // no-op; helpers stay in editor
  }

  private arenaWallDefs: Array<{ pos: [number, number, number]; size: [number, number, number] }> = [];

  private buildArena(sceneData: Scene): void {
    const physics = this.physics!;
    const scripts = this.scripts!;

    // Arena ground + walls (fixed).
    physics.addBody({ id: 'ground', type: 'static', collider: 'box', halfExtents: [ARENA_HALF, 0.2, ARENA_HALF], position: [0, FLOOR_TOP - 0.2, 0], friction: 0.85 });
    this.arenaWallDefs.forEach((w, i) => {
      physics.addBody({
        id: `wall-${i}`,
        type: 'static',
        collider: 'box',
        halfExtents: [w.size[0] / 2, w.size[1] / 2, w.size[2] / 2],
        position: w.pos,
        friction: 0.4,
        restitution: 0.2,
      });
    });

    // User scene entities: render all meshes; physics components become rigid bodies.
    for (const entity of Object.values(sceneData.data.entities)) {
      if (!entity.enabled) continue;
      const meshComp = entity.components.find((c) => (c.type === 'mesh' || c.type === 'model') && c.enabled);
      const physicsComp = entity.components.find((c) => c.type === 'physics' && c.enabled);
      const [px, py, pz] = entity.transform.position;
      const [rx, ry, rz, rw] = entity.transform.rotation;
      const [sx, sy, sz] = entity.transform.scale;
      const modelAssetId = typeof meshComp?.data.modelAssetId === 'string' ? (meshComp.data.modelAssetId as string) : null;
      let obj: THREE.Object3D = new THREE.Group();
      let spin = 0;

      if (meshComp && !modelAssetId) {
        const shape = String(meshComp.data.shape ?? 'box');
        const mesh = new THREE.Mesh(geometryFor(shape), makeMaterial(String(meshComp.data.color ?? '#22d3ee'), meshComp.data));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        obj = mesh;
        spin = typeof meshComp.data.spin === 'number' ? meshComp.data.spin : 0;
      } else if (meshComp && modelAssetId && this.modelProvider && !physicsComp) {
        const holder = new THREE.Group();
        obj = holder;
        const entityId = entity.id;
        this.modelProvider
          .getModel(modelAssetId)
          .then((loaded) => {
            if (!loaded || this.disposed) return;
            holder.add(loaded.object);
            this.modelGroupByEntity.set(entityId, loaded.object);
            this.tempObjects.push(loaded.object);
          })
          .catch(() => {
            this.onLog?.(`Failed to load model for "${entity.name}"`, 'warn');
          });
      }
      obj.position.set(px, py, pz);
      obj.quaternion.set(rx, ry, rz, rw);
      obj.scale.set(sx, sy, sz);
      this.actorGroup.add(obj);

      if (spin !== 0) this.modelBindings.push({ object: obj, spin, baseRotation: [rx, ry, rz] });

      if (physicsComp) {
        const data = physicsComp.data;
        const bodyType = data.bodyType === 'static' || data.bodyType === 'kinematic' ? data.bodyType : 'dynamic';
        const collider = data.collider === 'sphere' || data.collider === 'capsule' ? data.collider : 'box';
        const size = typeof data.size === 'number' ? data.size : 0.55;
        const sensor = data.sensor === true;
        physics.addBody({
          id: entity.id,
          type: bodyType,
          collider,
          halfExtents: [size * Math.max(0.2, Math.abs(sx)), size * Math.max(0.2, Math.abs(sy)), size * Math.max(0.2, Math.abs(sz))],
          radius: size * Math.max(0.2, Math.abs(Math.max(sx, sy, sz))),
          halfHeight: size * Math.max(0.2, Math.abs(sy)),
          position: [px, py, pz],
          rotation: [rx, ry, rz, rw],
          friction: typeof data.friction === 'number' ? data.friction : 0.7,
          restitution: typeof data.restitution === 'number' ? data.restitution : 0.1,
          sensor,
        });
        if (bodyType !== 'static') this.dynamicLinks.push({ mesh: obj, bodyId: entity.id });
      }
    }

    // --- Player actor ---
    const playerGroup = new THREE.Group();
    const playerMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.2 });
    const playerBall = new THREE.Mesh(new THREE.SphereGeometry(0.45, 28, 28), playerMat);
    playerBall.castShadow = true;
    playerGroup.add(playerBall);
    const visor = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.34, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.7 }),
    );
    visor.rotation.x = Math.PI / 2;
    visor.position.set(0, 0.12, 0.44);
    playerGroup.add(visor);
    this.playerMesh = playerBall;
    this.actorGroup.add(playerGroup);
    physics.addBody({
      id: 'player',
      type: 'dynamic',
      collider: 'sphere',
      radius: 0.45,
      position: [0, -0.4, 3.8],
      friction: 0.15,
      restitution: 0,
    });
    this.dynamicLinks.push({ mesh: playerGroup, bodyId: 'player' });

    const playerHandle: ScriptEntityHandle = {
      id: 'player',
      name: 'Player',
      getPosition: () => physics.getTransform('player')?.position ?? [0, 0, 0],
      setPosition: (p) => physics.setTranslation('player', p),
      translate: (dx, dy, dz) => {
        const p = physics.getTransform('player')?.position ?? [0, 0, 0];
        physics.setTranslation('player', [p[0] + dx, p[1] + dy, p[2] + dz]);
      },
      setVelocity: (v) => physics.setLinearVelocity('player', v),
      getVelocity: () => physics.getLinearVelocity('player'),
      applyImpulse: (i) => physics.applyImpulse('player', i),
      setRotationY: (radians) => {
        playerGroup.rotation.y = radians;
      },
    };

    // --- Sentry actor ---
    const sentryGroup = new THREE.Group();
    const sentryMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xf472b6, emissiveIntensity: 0.85, metalness: 0.5, roughness: 0.25 });
    const sentryCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), sentryMat);
    sentryCore.castShadow = true;
    sentryGroup.add(sentryCore);
    const sentryRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.045, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.8 }),
    );
    sentryRing.rotation.x = Math.PI / 2;
    sentryGroup.add(sentryRing);
    sentryGroup.position.set(-4.4, -0.45, -4.2);
    this.sentryMesh = sentryGroup;
    this.actorGroup.add(sentryGroup);
    const sentryPos: Vec3 = [-4.4, -0.45, -4.2];
    this.sentryHandle = {
      id: 'sentry',
      name: 'Sentry',
      getPosition: () => [sentryPos[0], sentryPos[1], sentryPos[2]],
      setPosition: (p) => {
        sentryPos[0] = p[0];
        sentryPos[1] = p[1];
        sentryPos[2] = p[2];
        sentryGroup.position.set(p[0], p[1], p[2]);
      },
      translate: (dx, dy, dz) => {
        sentryPos[0] += dx;
        sentryPos[1] += dy;
        sentryPos[2] += dz;
        sentryGroup.position.set(sentryPos[0], sentryPos[1], sentryPos[2]);
      },
      setVelocity: () => {},
      getVelocity: () => [0, 0, 0],
      applyImpulse: () => {},
      setRotationY: (radians) => {
        sentryGroup.rotation.y = radians;
      },
    };

    // --- Shards (collectibles) ---
    const coinPositions: Array<[number, number, number]> = [
      [2.2, -0.8, 2.0],
      [-3.0, -0.8, 1.0],
      [3.4, -0.8, -2.4],
      [-2.2, -0.8, -3.0],
      [0.0, -0.8, -4.6],
    ];
    this.coinsTotal = coinPositions.length;
    coinPositions.forEach((pos, i) => {
      const shard = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.11, 12, 36),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 1.1, metalness: 0.7, roughness: 0.2 }),
      );
      shard.position.set(pos[0], pos[1], pos[2]);
      shard.castShadow = true;
      this.actorGroup.add(shard);
      this.coins.push({ index: i, mesh: shard, position: pos, collected: false });
      physics.addBody({
        id: `coin-${i}`,
        type: 'static',
        collider: 'sphere',
        radius: 0.62,
        position: pos,
        sensor: true,
      });
    });

    // --- Scripts ---
    const ui: ScriptUiApi = {
      emit: (type, payload) => {
        if (type === 'jump') this.onLog?.('jump', 'info');
        void payload;
      },
    };
    const makeContext = (entity: ScriptEntityHandle): ScriptContext =>
      scripts.createContext(entity, {
        input: this.input,
        audio: this.audio,
        physics: {
          raycast: (origin, dir, maxDistance, excludeSelf = true) => {
            const hit = physics.raycast(origin, dir, maxDistance, excludeSelf ? entity.id : undefined);
            return hit ? { bodyId: hit.bodyId, distance: hit.distance, point: hit.point } : null;
          },
        },
        ui,
        log: (msg) => this.onLog?.(msg, 'info'),
      });

    const playerScript = createPlayerScript();
    scripts.attach('player', playerScript, makeContext(playerHandle));

    const waypoints = [
      { x: -4.5, z: -4.2 },
      { x: 4.4, z: -4.4 },
      { x: 4.6, z: 2.8 },
      { x: -4.6, z: 2.8 },
    ];
    const sentryScript: NexoraScript = createSentryScript({
      grid: this.grid,
      waypoints,
      getPlayerPosition: () => physics.getTransform('player')?.position ?? [0, 0, 0],
      onCaught: (pos) => this.onCaught(pos),
      onState: (state) => {
        this.sentryStateName = state;
      },
    });
    scripts.attach('sentry', sentryScript, makeContext(this.sentryHandle));
    scripts.start();

    // Reset camera behind the player.
    this.cameraYaw = 0;
    this.cameraPitch = 0.42;
    const p = physics.getTransform('player')?.position ?? [0, 0, 3.8];
    this.camera.position.set(p[0], p[1] + 3.2, p[2] + 6.2);
    this.camera.lookAt(p[0], p[1] + 0.6, p[2]);
  }

  private sentryHandle: ScriptEntityHandle | null = null;

  private onCollisionEvent(a: string | null, b: string | null, started: boolean): void {
    if (!started || this.statusValue !== 'running' || !this.physics) return;
    const pair = [a, b];
    if (!pair.includes('player')) return;
    const other = a === 'player' ? b : a;
    if (!other || !other.startsWith('coin-')) return;
    const idx = Number(other.slice(5));
    const coin = this.coins.find((c) => c.index === idx);
    if (!coin || coin.collected) return;
    coin.collected = true;
    this.score++;
    coin.mesh.visible = false;
    this.physics.removeBody(`coin-${idx}`);
    this.audio.playTone({ frequency: 660, endFrequency: 1320, duration: 0.18, type: 'triangle', volume: 0.22 });
    this.onLog?.(`Shard collected (${this.score}/${this.coinsTotal})`, 'info');
    if (this.scripts) {
      // Script hooks receive collisions for attached entities (player has no onCollision handler, kept for SDK demos).
    }
    if (this.score >= this.coinsTotal) {
      this.statusValue = 'victory';
      this.engine.pause();
      this.audio.playTone({ frequency: 523, endFrequency: 1046, duration: 0.5, type: 'sine', volume: 0.25 });
      this.onLog?.('All shards collected — arena cleared!', 'info');
    }
  }

  private onCaught(sentryPos: Vec3): void {
    if (this.statusValue !== 'running' || this.invulnerable > 0 || !this.physics) return;
    this.health = Math.max(0, this.health - 34);
    this.invulnerable = 1.4;
    const p = this.physics.getTransform('player')?.position ?? [0, 0, 0];
    const dx = p[0] - sentryPos[0];
    const dz = p[2] - sentryPos[2];
    const len = Math.hypot(dx, dz) || 1;
    this.physics.setLinearVelocity('player', [(dx / len) * 6.5, 5.2, (dz / len) * 6.5]);
    this.audio.playTone({ frequency: 220, endFrequency: 90, duration: 0.28, type: 'sawtooth', volume: 0.22 });
    this.onLog?.(`Sentry caught you — health ${this.health}`, 'warn');
    if (this.health <= 0) {
      this.statusValue = 'gameover';
      this.engine.pause();
      this.audio.playTone({ frequency: 180, endFrequency: 60, duration: 0.6, type: 'square', volume: 0.2 });
    }
  }

  // --- Frame loop ---
  private tick(delta: number): void {
    if (this.disposed) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.lastTickStamp > 0) {
      const ms = Math.max(0.1, Math.min(200, now - this.lastTickStamp));
      this.frameMsEma = this.frameMsEma * 0.9 + ms * 0.1;
      this.frameTimes.push(ms);
      if (this.frameTimes.length > 180) this.frameTimes.shift();
    }
    this.lastTickStamp = now;
    this.fpsFrames++;
    if (!this.fpsStamp) this.fpsStamp = now;
    if (now - this.fpsStamp >= 500) {
      this.fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsStamp));
      this.fpsFrames = 0;
      this.fpsStamp = now;
    }

    if (this.statusValue !== 'running') {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const dt = Math.min(0.1, delta);
    this.elapsed += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.input.pollGamepad();
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= FIXED_STEP && steps < 5) {
      this.fixedStep(FIXED_STEP);
      this.accumulator -= FIXED_STEP;
      steps++;
    }
    if (steps === 5) this.accumulator = 0;
    // Per-frame script logic (AI steering, timers).
    if (this.scripts) this.scripts.update(dt);
    this.updateActors(dt);
    this.updateCamera(dt);
    this.input.endFrame();
    this.renderer.render(this.scene, this.camera);
  }

  private fixedStep(dt: number): void {
    if (!this.physics) return;
    if (this.scripts) this.scripts.fixedUpdate(dt);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.physics.step(dt);
    const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    this.physicsMsEma = this.physicsMsEma * 0.9 + ms * 0.1;
  }

  private updateActors(dt: number): void {
    if (!this.physics) return;
    for (const link of this.dynamicLinks) {
      const t = this.physics.getTransform(link.bodyId);
      if (!t) continue;
      link.mesh.position.set(t.position[0], t.position[1], t.position[2]);
      link.mesh.quaternion.set(t.rotation[0], t.rotation[1], t.rotation[2], t.rotation[3]);
    }
    for (const coin of this.coins) {
      if (coin.collected) continue;
      coin.mesh.rotation.y += dt * 2.4;
      coin.mesh.position.y = coin.position[1] + Math.sin(this.elapsed * 2.2 + coin.index) * 0.12;
    }
    for (const binding of this.modelBindings) {
      if (binding.spin !== 0) {
        binding.object.rotation.y = this.elapsed * binding.spin;
        binding.object.rotation.x = Math.sin(this.elapsed * 0.4 * binding.spin) * 0.15;
      }
    }
    if (this.playerMesh) {
      const p = this.physics.getTransform('player')?.position;
      if (p) this.audio.setListenerPosition([p[0], p[1], p[2]]);
      this.playerMesh.rotation.y += dt * 0.6;
    }
    if (this.sentryMesh) {
      const ring = this.sentryMesh.children[1];
      if (ring) ring.rotation.z += dt * 2.2;
    }
    // Pulse visual feedback while invulnerable.
    if (this.playerMesh) {
      const mat = this.playerMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = this.invulnerable > 0 ? 0.5 + Math.sin(this.elapsed * 30) * 0.5 : 0.9;
    }
  }

  private updateCamera(dt: number): void {
    if (!this.physics) return;
    const p = this.physics.getTransform('player')?.position ?? [0, 0, 0];
    const dist = 6.4;
    const cp = Math.cos(this.cameraPitch);
    const desired: [number, number, number] = [
      p[0] + Math.sin(this.cameraYaw) * cp * dist,
      p[1] + Math.sin(this.cameraPitch) * dist + 0.4,
      p[2] + Math.cos(this.cameraYaw) * cp * dist,
    ];
    const k = 1 - Math.exp(-dt * 9);
    this.camera.position.x += (desired[0] - this.camera.position.x) * k;
    this.camera.position.y += (desired[1] - this.camera.position.y) * k;
    this.camera.position.z += (desired[2] - this.camera.position.z) * k;
    this.camera.lookAt(p[0], p[1] + 0.55, p[2]);
  }

  // --- HUD/metrics ---
  getHud(): PlayHud {
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    const p95 = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    const perf = typeof performance !== 'undefined' ? (performance as Performance & { memory?: { usedJSHeapSize?: number } }) : undefined;
    const jsHeapMB = perf?.memory?.usedJSHeapSize ? Math.round((perf.memory.usedJSHeapSize / 1048576) * 10) / 10 : null;
    return {
      status: this.statusValue,
      score: this.score,
      coinsTotal: this.coinsTotal,
      health: this.health,
      sentryState: this.sentryStateName,
      metrics: {
        fps: this.fps,
        frameMs: Math.round(this.frameMsEma * 10) / 10,
        p95FrameMs: Math.round(p95 * 10) / 10,
        physicsMs: Math.round(this.physicsMsEma * 100) / 100,
        scriptUpdateMs: Math.round((this.scripts?.metrics.updateMs ?? 0) * 100) / 100,
        scriptFixedMs: Math.round((this.scripts?.metrics.fixedUpdateMs ?? 0) * 100) / 100,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        jsHeapMB,
        pixelRatio: Math.round(this.renderer.getPixelRatio() * 100) / 100,
        quality: this.qualityValue,
      },
    };
  }

  /** Exportable benchmark report (no personal data). */
  getReport(): Record<string, unknown> {
    const hud = this.getHud();
    return {
      kind: 'nexora.benchmark',
      version: 1,
      timestamp: new Date().toISOString(),
      runtime: 'web',
      hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : null,
      deviceMemoryGB: typeof navigator !== 'undefined' ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null) : null,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
      quality: this.qualityValue,
      status: hud.status,
      metrics: hud.metrics,
      scripts: this.scripts?.metrics ?? null,
      scriptErrors: this.scripts?.errors.length ?? 0,
      sentryState: hud.sentryState,
    };
  }

  get status(): PlayStatus {
    return this.statusValue;
  }

  get audioSystem(): AudioSystem {
    return this.audio;
  }

  get physicsWorld(): PhysicsWorld | null {
    return this.physics;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver?.disconnect();
    window.removeEventListener('orientationchange', this.resize);
    this.unsubCollision?.();
    try {
      this.scripts?.destroy();
    } catch {
      /* ignore */
    }
    try {
      if (this.engine.state !== 'disposed') this.engine.dispose();
    } catch {
      /* state may be stopped */
    }
    this.input.dispose();
    this.audio.dispose();
    this.physics?.dispose();
    this.physics = null;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose?.();
    });
    for (const m of this.modelGroupByEntity.values()) disposeModel(m);
    this.modelGroupByEntity.clear();
    this.tempObjects.length = 0;
    try {
      this.renderer.dispose();
    } catch {
      /* ignore */
    }
  }
}
