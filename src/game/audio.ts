/**
 * Sound for the whole game, synthesised with the Web Audio API: a soft looping background tune and short effects
 * (cash, spending, building, leasing…). Nothing is downloaded and no audio files ship with the game.
 *
 * Browsers only allow sound after the player has touched the page, so the audio context is created on the first
 * tap. Music and effects can be switched off separately (settings are saved in the game state).
 */
export type Sfx = 'tap' | 'sale' | 'cash' | 'spend' | 'build' | 'lease' | 'unlock' | 'month' | 'error' | 'alert';

// Chords of the loop (one bar each, 8 eighth notes at 84 bpm): Cmaj7 – Am7 – Dm7 – G7
const BAR: { notes: number[]; bass: number }[] = [
  { notes: [261.63, 329.63, 392.0, 493.88], bass: 65.41 },
  { notes: [220.0, 261.63, 329.63, 392.0], bass: 55.0 },
  { notes: [293.66, 349.23, 440.0, 523.25], bass: 73.42 },
  { notes: [196.0, 246.94, 293.66, 349.23], bass: 49.0 },
];
const EIGHTH = 60 / 84 / 2;
const ARP = [0, 1, 2, 3, 2, 1, 2, 1]; // which chord note the plucked arpeggio plays on each eighth
const LOOKAHEAD = 0.4;

class AudioManager {
  private ctx?: AudioContext;
  private musicGain?: GainNode;
  private sfxGain?: GainNode;
  private noise?: AudioBuffer;
  private timer?: ReturnType<typeof setInterval>;
  private nextTime = 0;
  private step = 0;
  private lastSale = 0;
  private musicOn = true;
  private sfxOn = true;
  private paused = false;
  private armed = false;

  /** Listen for the first tap/key (browsers require it before any sound can play). */
  arm(): void {
    if (this.armed || typeof window === 'undefined') return;
    this.armed = true;
    const unlock = (): void => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      this.unlock();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  setEnabled(music: boolean, sfx: boolean): void {
    this.musicOn = music;
    this.sfxOn = sfx;
    this.applyMusic();
  }

  /** Pause everything while the tab or app is in the background. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private unlock(): void {
    if (this.ctx) return;
    try {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
    } catch {
      return; // no audio available: the game stays silent
    }
    const ctx = this.ctx;
    this.musicGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.musicGain.gain.value = 0.55;
    this.sfxGain.gain.value = 0.8;
    this.musicGain.connect(ctx.destination);
    this.sfxGain.connect(ctx.destination);
    // one second of white noise, reused for hats and swooshes
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    if (!this.paused) void ctx.resume();
    this.applyMusic();
  }

  private applyMusic(): void {
    if (!this.ctx) return;
    if (this.musicOn && !this.timer) {
      this.nextTime = this.ctx.currentTime + 0.1;
      this.step = 0;
      this.timer = setInterval(() => this.schedule(), 120);
    } else if (!this.musicOn && this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  // ---------------------------------------------------------------- music

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || this.paused || ctx.state !== 'running') return;
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.05; // fell behind: skip ahead
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += EIGHTH;
      this.step = (this.step + 1) % (BAR.length * 8);
    }
  }

  private playStep(step: number, t: number): void {
    const bar = BAR[Math.floor(step / 8) % BAR.length] as (typeof BAR)[number];
    const beat = step % 8;
    if (beat === 0) {
      for (const f of bar.notes) this.note(f, t, EIGHTH * 8, 'triangle', 0.035, 'music', 0.5); // soft pad
    }
    if (beat === 0 || beat === 3 || beat === 4) this.note(bar.bass, t, EIGHTH * 1.6, 'sine', 0.16, 'music', 0.01);
    this.note((bar.notes[ARP[beat] as number] as number) * 2, t, EIGHTH * 0.9, 'triangle', 0.05, 'music', 0.005); // pluck
    if (beat % 2 === 1) this.hat(t, 0.012);
  }

  // ---------------------------------------------------------------- building blocks

  private note(
    freq: number,
    t: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    bus: 'music' | 'sfx',
    attack = 0.005,
    endFreq?: number,
  ): void {
    const ctx = this.ctx;
    const out = bus === 'music' ? this.musicGain : this.sfxGain;
    if (!ctx || !out) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private hat(t: number, gain: number, dur = 0.05, bus: 'music' | 'sfx' = 'music', freq = 7000): void {
    const ctx = this.ctx;
    const out = bus === 'music' ? this.musicGain : this.sfxGain;
    if (!ctx || !out || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // ---------------------------------------------------------------- effects

  sfx(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn || this.paused || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    const tone = (f: number, at: number, d: number, type: OscillatorType, g: number, end?: number): void =>
      this.note(f, t + at, d, type, g, 'sfx', 0.004, end);
    switch (name) {
      case 'tap':
        tone(880, 0, 0.04, 'sine', 0.07);
        break;
      case 'sale': {
        // a little till "ka-ching"; sales can be frequent, so keep them sparse and quiet
        if (ctx.currentTime - this.lastSale < 0.18) return;
        this.lastSale = ctx.currentTime;
        tone(1319, 0, 0.07, 'triangle', 0.13);
        tone(1976, 0.06, 0.2, 'triangle', 0.12);
        break;
      }
      case 'cash':
        [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.055, 0.14, 'triangle', 0.13));
        break;
      case 'spend':
        tone(700, 0, 0.16, 'sine', 0.16, 330);
        this.hat(t, 0.1, 0.12, 'sfx', 1800);
        tone(1568, 0.1, 0.1, 'triangle', 0.08);
        break;
      case 'build':
        tone(130, 0, 0.22, 'sine', 0.4, 55); // thud
        this.hat(t, 0.16, 0.06, 'sfx', 900); // hammer
        this.hat(t + 0.13, 0.12, 0.06, 'sfx', 900);
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28 + i * 0.09, 0.28, 'triangle', 0.15));
        tone(2093, 0.66, 0.4, 'sine', 0.07);
        break;
      case 'lease':
        [784, 988, 1175].forEach((f, i) => tone(f, i * 0.08, 0.2, 'triangle', 0.14));
        [1568, 1976, 2349, 2637].forEach((f, i) => tone(f, 0.28 + i * 0.05, 0.14, 'triangle', 0.1));
        break;
      case 'unlock':
        [523, 659, 784].forEach((f, i) => tone(f, i * 0.1, 0.3, 'sine', 0.16));
        tone(1047, 0.32, 0.5, 'triangle', 0.12);
        break;
      case 'month':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.45, 'triangle', 0.12));
        break;
      case 'alert':
        tone(880, 0, 0.12, 'square', 0.07);
        tone(660, 0.14, 0.2, 'square', 0.07);
        break;
      case 'error':
        tone(190, 0, 0.12, 'sawtooth', 0.09);
        tone(150, 0.1, 0.18, 'sawtooth', 0.09);
        break;
    }
  }
}

export const audio = new AudioManager();
