import * as THREE from 'three';
import type { AnimationClip } from 'three';

export interface ClipInfo {
  name: string;
  duration: number;
  tracks: number;
}

/**
 * Animation playback (Phase 5): wraps THREE.AnimationMixer for imported glTF
 * clips. Deterministic dispose; only one primary action at a time per mixer.
 */
export class AnimationController {
  private mixer: THREE.AnimationMixer | null = null;
  private clips: Record<string, AnimationClip> = {};
  private current: THREE.AnimationAction | null = null;
  private currentName: string | null = null;
  private speed = 1;

  register(root: THREE.Object3D, clips: AnimationClip[]): ClipInfo[] {
    this.dispose();
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = {};
    for (const clip of clips) this.clips[clip.name || `clip_${Object.keys(this.clips).length}`] = clip;
    return this.list();
  }

  list(): ClipInfo[] {
    return Object.values(this.clips).map((c) => ({ name: c.name, duration: c.duration, tracks: c.tracks.length }));
  }

  play(name?: string, loop: boolean = true): boolean {
    if (!this.mixer) return false;
    const clipName = name ?? Object.keys(this.clips)[0];
    const clip = clipName ? this.clips[clipName] : undefined;
    if (!clip) return false;
    this.current?.stop();
    const action = this.mixer.clipAction(clip);
    action.reset();
    action.loop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
    action.clampWhenFinished = !loop;
    action.timeScale = this.speed;
    action.play();
    this.current = action;
    this.currentName = clipName!;
    return true;
  }

  pause(): void {
    if (this.current) this.current.paused = true;
  }

  resume(): void {
    if (this.current) this.current.paused = false;
  }

  stop(): void {
    this.current?.stop();
    this.current = null;
    this.currentName = null;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    if (this.current) this.current.timeScale = speed;
  }

  get activeClip(): string | null {
    return this.currentName;
  }

  get isPlaying(): boolean {
    return !!this.current && this.current.isRunning();
  }

  update(dt: number): void {
    this.mixer?.update(dt * 1);
  }

  dispose(): void {
    this.current?.stop();
    this.mixer?.stopAllAction();
    this.mixer?.uncacheRoot(this.mixer.getRoot() as THREE.Object3D);
    this.mixer = null;
    this.clips = {};
    this.current = null;
    this.currentName = null;
  }
}
