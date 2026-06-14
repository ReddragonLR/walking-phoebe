/**
 * Tiny WebAudio synth for game feedback (PRD §10). Every sound is generated —
 * no assets. The context is created lazily on the first user gesture (no
 * autoplay surprises) and everything respects the mute toggle. (Math.random is
 * fine here: audio is cosmetic and outside the deterministic engine.)
 */
export type SfxName =
  | 'bark'
  | 'throw'
  | 'delivery'
  | 'prank'
  | 'annoy'
  | 'shoo'
  | 'miss'
  | 'crash'
  | 'bundle'
  | 'treat'
  | 'extraLife'
  | 'combo'
  | 'dayclear'
  | 'gameover'
  | 'win'
  | 'start'
  | 'pause'
  | 'noAmmo';

export class AudioEngine {
  muted: boolean;
  private ctx: AudioContext | null = null;
  private lastBark = 0;

  constructor(muted: boolean) {
    this.muted = muted;
    const unlock = (): void => {
      this.ensure()?.resume();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  play(name: SfxName, intensity = 1): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'bark': {
        const now = performance.now();
        if (now - this.lastBark < 90) return;
        this.lastBark = now;
        this.blip(ctx, t, 360, 240, 0.07, 'square', 0.12);
        this.blip(ctx, t + 0.09, 300, 200, 0.08, 'square', 0.11);
        break;
      }
      case 'throw':
        this.blip(ctx, t, 240, 520, 0.09, 'sawtooth', 0.08);
        break;
      case 'delivery':
        this.blip(ctx, t, 520, 760, 0.09, 'sine', 0.16);
        this.blip(ctx, t + 0.08, 880, 990, 0.12, 'triangle', 0.14);
        break;
      case 'prank':
        this.noise(ctx, t, 0.05, 0.16);
        this.blip(ctx, t, 900, 1300, 0.06, 'square', 0.1);
        break;
      case 'annoy':
        this.blip(ctx, t, 320, 120, 0.22, 'sawtooth', 0.13);
        break;
      case 'shoo':
        this.blip(ctx, t, 700, 1100, 0.06, 'triangle', 0.12);
        break;
      case 'miss':
        this.blip(ctx, t, 180, 120, 0.1, 'sine', 0.07);
        break;
      case 'crash':
        this.noise(ctx, t, 0.14, 0.3);
        this.blip(ctx, t, 160, 70, 0.18, 'square', 0.16);
        break;
      case 'bundle':
        this.blip(ctx, t, 600, 900, 0.05, 'square', 0.1);
        this.blip(ctx, t + 0.06, 900, 1200, 0.07, 'square', 0.1);
        break;
      case 'treat':
        this.blip(ctx, t, 660, 880, 0.08, 'triangle', 0.12);
        break;
      case 'extraLife': {
        const notes = [523, 659, 784, 1046];
        notes.forEach((f, i) => this.blip(ctx, t + i * 0.08, f, f, 0.12, 'triangle', 0.12));
        break;
      }
      case 'combo': {
        const f = 440 + Math.min(intensity, 8) * 70;
        this.blip(ctx, t, f, f * 1.4, 0.07, 'square', 0.1);
        break;
      }
      case 'dayclear': {
        const notes = [523, 659, 784, 988];
        notes.forEach((f, i) => this.blip(ctx, t + i * 0.1, f, f, 0.16, 'triangle', 0.14));
        break;
      }
      case 'gameover': {
        const notes = [523, 415, 349, 262];
        notes.forEach((f, i) => this.blip(ctx, t + i * 0.16, f, f * 0.96, 0.26, 'sawtooth', 0.12));
        break;
      }
      case 'win': {
        const notes = [523, 659, 784, 1046, 1318];
        notes.forEach((f, i) => this.blip(ctx, t + i * 0.12, f, f, 0.2, 'triangle', 0.15));
        this.blip(ctx, t + 0.62, 1568, 1568, 0.36, 'triangle', 0.13);
        break;
      }
      case 'start':
        this.blip(ctx, t, 392, 784, 0.16, 'triangle', 0.13);
        break;
      case 'pause':
        this.blip(ctx, t, 500, 300, 0.1, 'sine', 0.1);
        break;
      case 'noAmmo':
        this.blip(ctx, t, 200, 150, 0.08, 'square', 0.08);
        break;
    }
  }

  private blip(
    ctx: AudioContext,
    t: number,
    fromHz: number,
    toHz: number,
    dur: number,
    type: OscillatorType,
    vol: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, t);
    if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(Math.max(toHz, 1), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(ctx: AudioContext, t: number, dur: number, vol: number): void {
    const buffer = ctx.createBuffer(
      1,
      Math.max(1, Math.floor(ctx.sampleRate * dur)),
      ctx.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(gain).connect(ctx.destination);
    src.start(t);
  }
}
