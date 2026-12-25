import type { IRendererAdapter, RenderContext, RendererCapabilities, RendererBackend } from './rendererAdapter';
import * as THREE from 'three';

/**
 * WebGL 2 baseline renderer adapter built on Three.js WebGLRenderer.
 * Owns the Three renderer and scene; disposes GPU resources deterministically
 * and handles context loss by reporting (recovery UX is editor-side).
 */
export class WebGLRendererAdapter implements IRendererAdapter {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private contextLost = false;
  readonly backend: RendererBackend = 'webgl2';
  capabilities: RendererCapabilities;

  constructor() {
    this.capabilities = {
      webgl2: true,
      webgpu: false,
      active: 'webgl2',
      maxTextureSize: null,
      gpuDescription: null,
    };
  }

  async init(context: RenderContext): Promise<void> {
    this.renderer = new THREE.WebGLRenderer({ canvas: context.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(context.pixelRatio);
    this.renderer.setClearColor(0x101014, 1);
    this.capabilities.maxTextureSize = this.renderer.capabilities.maxTextureSize;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
    this.resize(context.canvas.clientWidth || 1, context.canvas.clientHeight || 1);

    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private get canvas(): HTMLCanvasElement {
    return this.renderer!.domElement;
  }

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    // Three.js re-initializes GPU state on next render after restore.
  };

  /** Assign the active scene graph root and camera (engine-owned). */
  setScene(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.scene = scene;
    this.camera = camera;
  }

  render(delta: number): void {
    if (!this.renderer || !this.scene || !this.camera) return;
    if (this.contextLost) return;
    this.renderer.render(this.scene, this.camera);
    void delta;
  }

  resize(width: number, height: number): void {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  pause(): void {
    /* nothing GPU-side to do; frame loop is stopped by the engine */
  }

  resume(): void {
    /* nothing GPU-side to do */
  }

  dispose(): void {
    this.canvas?.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas?.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.scene?.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
