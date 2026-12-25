/**
 * Audio system (Phase 6): gesture-unlocked WebAudio with music/sfx buses,
 * procedural tones for feedback, buffer playback and optional positional
 * panners. Gracefully degrades to a silent no-op when WebAudio is unavailable.
 */
export type BusName = 'master' | 'music' | 'sfx';

export interface ToneOptions {
  frequency?: number;
  endFrequency?: number;
  duration?: number;
  type?: OscillatorType;
  bus?: BusName;
  volume?: number;
  position?: [number, number, number];
}

export interface AudioStatus {
  available: boolean;
  unlocked: boolean;
  muted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  activeSources: number;
}

type Ctx = AudioContext;

export class AudioSystem {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private volumes: Record<BusName, number> = { master: 0.8, music: 0.5, sfx: 0.8 };
  private muted = false;
  private active = new Set<AudioScheduledSourceNode>();
  private listenerPos: [number, number, number] = [0, 0, 0];
  private available: boolean;

  constructor(private readonly contextFactory?: () => Ctx | null) {
    this.available =
      contextFactory !== undefined
        ? true
        : typeof window !== 'undefined' && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (contextFactory) this.ctx = contextFactory();
  }

  /** Must be called from a user gesture (tap/click) on browsers/WebViews. */
  async unlock(): Promise<boolean> {
    try {
      if (!this.ctx) {
        if (this.contextFactory) this.ctx = this.contextFactory();
        else if (typeof window !== 'undefined') {
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!AC) return false;
          this.ctx = new AC();
        }
      }
      if (!this.ctx) return false;
      if (!this.master) this.buildGraph(this.ctx);
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return true;
    } catch {
      this.ctx = null;
      this.available = false;
      return false;
    }
  }

  private buildGraph(ctx: Ctx): void {
    this.master = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(ctx.destination);
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master?.gain.setTargetAtTime(this.muted ? 0 : this.volumes.master, t, 0.02);
    this.musicBus?.gain.setTargetAtTime(this.volumes.music, t, 0.02);
    this.sfxBus?.gain.setTargetAtTime(this.volumes.sfx, t, 0.02);
  }

  get status(): AudioStatus {
    return {
      available: this.available,
      unlocked: !!this.ctx && this.ctx.state === 'running',
      muted: this.muted,
      masterVolume: this.volumes.master,
      musicVolume: this.volumes.music,
      sfxVolume: this.volumes.sfx,
      activeSources: this.active.size,
    };
  }

  setVolume(bus: BusName, value: number): void {
    this.volumes[bus] = Math.max(0, Math.min(1, value));
    this.applyVolumes();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  setListenerPosition(pos: [number, number, number]): void {
    this.listenerPos = pos;
    if (this.ctx?.listener && this.ctx.listener.positionX) {
      const t = this.ctx.currentTime;
      this.ctx.listener.positionX.setTargetAtTime(pos[0], t, 0.02);
      this.ctx.listener.positionY.setTargetAtTime(pos[1], t, 0.02);
      this.ctx.listener.positionZ.setTargetAtTime(pos[2], t, 0.02);
    }
  }

  /** Play a short synthesized feedback tone. No-op when audio is locked/unavailable. */
  playTone(opts: ToneOptions = {}): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    try {
      const ctx = this.ctx;
      const bus = opts.bus === 'music' ? this.musicBus! : this.sfxBus;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const dur = Math.max(0.03, opts.duration ?? 0.15);
      const vol = Math.max(0, Math.min(1, opts.volume ?? 0.25));
      osc.type = opts.type ?? 'sine';
      osc.frequency.setValueAtTime(opts.frequency ?? 440, now);
      if (opts.endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFrequency), now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      let destination: AudioNode = bus;
      if (opts.position && ctx.createPanner) {
        const panner = ctx.createPanner();
        panner.panningModel = 'equalpower';
        panner.distanceModel = 'inverse';
        panner.refDistance = 1.5;
        panner.maxDistance = 30;
        panner.positionX.value = opts.position[0];
        panner.positionY.value = opts.position[1];
        panner.positionZ.value = opts.position[2];
        panner.connect(bus);
        destination = panner;
      }
      osc.connect(gain);
      gain.connect(destination);
      this.active.add(osc);
      osc.onended = () => {
        this.active.delete(osc);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          /* already disconnected */
        }
      };
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      /* audio failure must never break gameplay */
    }
  }

  /** Decode and play an imported audio buffer. */
  async playBuffer(data: ArrayBuffer, opts: { bus?: BusName; volume?: number; loop?: boolean } = {}): Promise<AudioBufferSourceNode | null> {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    try {
      const buffer = await this.ctx.decodeAudioData(data.slice(0));
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = !!opts.loop;
      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, opts.volume ?? 0.8));
      src.connect(gain);
      gain.connect(opts.bus === 'music' ? this.musicBus! : this.sfxBus!);
      this.active.add(src);
      src.onended = () => {
        this.active.delete(src);
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          /* ignore */
        }
      };
      src.start();
      return src;
    } catch {
      return null;
    }
  }

  suspend(): void {
    void this.ctx?.suspend().catch(() => {});
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  dispose(): void {
    for (const src of this.active) {
      try {
        src.stop();
      } catch {
        /* ignore */
      }
    }
    this.active.clear();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
  }
}
