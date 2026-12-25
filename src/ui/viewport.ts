import * as THREE from 'three';
import type { Scene, SceneEntityData } from '@/engine';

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

interface MeshRecord {
  mesh: THREE.Mesh;
  shape: string;
}

/**
 * Live Three.js preview of the active NEXORA scene.
 * Canvases/objects live outside React; the engine's fixed-step tick calls frame().
 */
export class ViewportRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 120);
  private readonly world = new THREE.Group();
  private readonly ringA: THREE.Mesh;
  private readonly ringB: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly meshes = new Map<string, MeshRecord>();
  private activeScene: Scene | null = null;
  private observer: ResizeObserver | null = null;
  private resizeTarget: HTMLElement | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene.background = new THREE.Color(0x040816);
    this.scene.fog = new THREE.FogExp2(0x040816, 0.042);

    this.camera.position.set(0, 2.3, 7.2);
    this.camera.lookAt(0, 0.15, 0);

    // Environment: reflective floor, neon grid, rings, stars.
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(22, 72),
      new THREE.MeshStandardMaterial({ color: 0x070d20, metalness: 0.9, roughness: 0.35 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.62;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(40, 40, 0x22d3ee, 0x1d2b55);
    grid.position.y = -1.6;
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.38;
    this.scene.add(grid);

    this.ringA = new THREE.Mesh(
      new THREE.TorusGeometry(4.3, 0.025, 8, 140),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 }),
    );
    this.ringA.rotation.x = -Math.PI / 2;
    this.ringA.position.y = -1.55;
    this.scene.add(this.ringA);

    this.ringB = new THREE.Mesh(
      new THREE.TorusGeometry(2.5, 0.02, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.7 }),
    );
    this.ringB.rotation.x = -Math.PI / 2;
    this.ringB.position.y = -1.55;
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
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.09, transparent: true, opacity: 0.85 }),
    );
    this.scene.add(this.stars);

    this.scene.add(new THREE.AmbientLight(0x3b4a80, 1.4));
    const cyanLight = new THREE.PointLight(0x22d3ee, 160, 30);
    cyanLight.position.set(-4, 3.5, 3);
    this.scene.add(cyanLight);
    const pinkLight = new THREE.PointLight(0xf472b6, 120, 26);
    pinkLight.position.set(4.5, 2.2, -2);
    this.scene.add(pinkLight);
    const topLight = new THREE.PointLight(0xffffff, 60, 24);
    topLight.position.set(0, 6, 4);
    this.scene.add(topLight);
    const dirLight = new THREE.DirectionalLight(0x8899ff, 0.9);
    dirLight.position.set(3, 7, 2);
    this.scene.add(dirLight);

    this.scene.add(this.world);
  }

  observe(target: HTMLElement | null): void {
    this.resizeTarget = target ?? this.canvas.parentElement;
    if (!this.resizeTarget) return;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.resizeTarget);
    window.addEventListener('orientationchange', this.resize);
    this.resize();
  }

  resize = (): void => {
    const el = this.resizeTarget;
    if (!el) return;
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderOnce();
  };

  /** Bring the Three.js object graph in sync with the runtime Scene data. */
  sync(scene: Scene | null): void {
    this.activeScene = scene;
    if (!scene) {
      for (const [id, rec] of this.meshes) {
        this.world.remove(rec.mesh);
        rec.mesh.geometry.dispose();
        (rec.mesh.material as THREE.Material).dispose();
        this.meshes.delete(id);
      }
      this.renderOnce();
      return;
    }
    const seen = new Set<string>();
    for (const entity of Object.values(scene.data.entities)) {
      const comp = entity.components.find((c) => c.type === 'mesh' && c.enabled);
      if (!comp) continue;
      const shape = String(comp.data.shape ?? 'box');
      const color = String(comp.data.color ?? '#22d3ee');
      let rec = this.meshes.get(entity.id);
      if (!rec || rec.shape !== shape) {
        if (rec) {
          this.world.remove(rec.mesh);
          rec.mesh.geometry.dispose();
          (rec.mesh.material as THREE.Material).dispose();
        }
        const c = new THREE.Color(color);
        const material = new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.5,
          metalness: 0.55,
          roughness: 0.22,
        });
        const mesh = new THREE.Mesh(geometryFor(shape), material);
        this.world.add(mesh);
        rec = { mesh, shape };
        this.meshes.set(entity.id, rec);
      } else {
        const material = rec.mesh.material as THREE.MeshStandardMaterial;
        const c = new THREE.Color(color);
        material.color.copy(c);
        material.emissive.copy(c);
      }
      this.applyTransform(entity, rec.mesh);
      seen.add(entity.id);
    }
    for (const [id, rec] of [...this.meshes]) {
      if (seen.has(id)) continue;
      this.world.remove(rec.mesh);
      rec.mesh.geometry.dispose();
      (rec.mesh.material as THREE.Material).dispose();
      this.meshes.delete(id);
    }
    this.renderOnce();
  }

  private applyTransform(entity: SceneEntityData, object: THREE.Object3D): void {
    const [px, py, pz] = entity.transform.position;
    const [rx, ry, rz, rw] = entity.transform.rotation;
    const [sx, sy, sz] = entity.transform.scale;
    object.position.set(px, py, pz);
    object.quaternion.set(rx, ry, rz, rw);
    object.scale.set(sx, sy, sz);
  }

  /** Called from the engine tick: animate and render one frame. */
  frame(simTime: number): void {
    if (this.activeScene) {
      const rot = new THREE.Quaternion();
      const euler = new THREE.Euler();
      for (const entity of Object.values(this.activeScene.data.entities)) {
        const rec = this.meshes.get(entity.id);
        if (!rec) continue;
        this.applyTransform(entity, rec.mesh);
        const comp = entity.components.find((c) => c.type === 'mesh');
        const spin = Number(comp?.data.spin ?? 0);
        if (spin !== 0) {
          euler.set(0.38 * spin * simTime, spin * simTime, 0.18 * spin * simTime);
          rot.setFromEuler(euler);
          rec.mesh.quaternion.copy(rot);
          entity.transform.rotation = [rot.x, rot.y, rot.z, rot.w];
        }
      }
    }
    this.camera.position.x = Math.sin(simTime * 0.22) * 0.55;
    this.camera.position.y = 2.3 + Math.sin(simTime * 0.35) * 0.18;
    this.camera.lookAt(0, 0.15, 0);
    this.ringA.rotation.z = simTime * 0.05;
    this.ringB.rotation.z = -simTime * 0.08;
    this.stars.rotation.y = simTime * 0.004;
    this.renderer.render(this.scene, this.camera);
  }

  renderOnce(): void {
    if (this.renderer) this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.observer?.disconnect();
    this.observer = null;
    window.removeEventListener('orientationchange', this.resize);
    for (const rec of this.meshes.values()) {
      rec.mesh.geometry.dispose();
      (rec.mesh.material as THREE.Material).dispose();
    }
    this.meshes.clear();
    this.renderer.dispose();
  }
}
