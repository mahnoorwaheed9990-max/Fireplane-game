type Wave = OscillatorType;

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// A minor progression: Am – F – C – G
const ROOTS = [45, 41, 48, 43];
const THIRDS = [3, 4, 4, 4];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3];

/**
 * Tiny WebAudio synth: sound effects + a procedural chiptune loop.
 * Everything is generated at runtime, no assets required.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  muted = false;
  intensity = 0; // 0 = normal, 1 = boss

  private lastShoot = 0;
  private lastHit = 0;
  private lastBoom = 0;

  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;

  unlock() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(ctx.destination);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.55;
      this.sfxBus.connect(this.master);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.2;
      this.musicBus.connect(this.master);

      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  // ---------- primitives ----------
  private osc(
    dest: AudioNode,
    freq: number,
    dur: number,
    type: Wave,
    vol: number,
    at: number,
    slideTo?: number,
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(dest);
    o.start(at);
    o.stop(at + dur + 0.03);
  }

  private noise(
    dest: AudioNode,
    dur: number,
    vol: number,
    at: number,
    ftype: BiquadFilterType,
    f0: number,
    f1: number,
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = ftype;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.03);
  }

  private get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // ---------- sfx ----------
  shoot(level: number) {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    if (t - this.lastShoot < 0.075) return;
    this.lastShoot = t;
    const base = 900 + level * 60;
    this.osc(this.sfxBus, base, 0.08, "square", 0.045, t, base * 0.4);
  }

  hit() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    if (t - this.lastHit < 0.04) return;
    this.lastHit = t;
    this.osc(this.sfxBus, 220, 0.05, "square", 0.05, t, 120);
  }

  explode(size = 1) {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    if (t - this.lastBoom < 0.035) return;
    this.lastBoom = t;
    const d = 0.22 + size * 0.22;
    this.noise(this.sfxBus, d, 0.35 + size * 0.15, t, "lowpass", 2400, 140);
    this.osc(this.sfxBus, 130 - size * 20, d, "sine", 0.35, t, 38);
  }

  pickup() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    [660, 880, 1320].forEach((f, i) => this.osc(this.sfxBus!, f, 0.12, "triangle", 0.18, t + i * 0.06));
  }

  powerUp() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    [440, 554, 659, 880, 1109].forEach((f, i) =>
      this.osc(this.sfxBus!, f, 0.14, "square", 0.08, t + i * 0.05),
    );
  }

  hurt() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    this.noise(this.sfxBus, 0.5, 0.6, t, "lowpass", 3000, 100);
    this.osc(this.sfxBus, 300, 0.45, "sawtooth", 0.25, t, 50);
  }

  bomb() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    this.noise(this.sfxBus, 1.1, 0.8, t, "lowpass", 5000, 80);
    this.osc(this.sfxBus, 260, 0.9, "sine", 0.6, t, 28);
    this.osc(this.sfxBus, 90, 0.9, "sawtooth", 0.15, t, 30);
  }

  waveStart() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    this.osc(this.sfxBus, 523, 0.12, "square", 0.08, t);
    this.osc(this.sfxBus, 784, 0.2, "square", 0.08, t + 0.12);
  }

  bossWarning() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    for (let i = 0; i < 6; i++) {
      this.osc(this.sfxBus, i % 2 ? 330 : 440, 0.22, "sawtooth", 0.12, t + i * 0.26);
    }
  }

  gameOver() {
    if (!this.ctx || !this.sfxBus) return;
    const t = this.now;
    [392, 330, 262, 196].forEach((f, i) =>
      this.osc(this.sfxBus!, f, 0.4, "triangle", 0.25, t + i * 0.22, f * 0.9),
    );
  }

  click() {
    if (!this.ctx || !this.sfxBus) return;
    this.osc(this.sfxBus, 720, 0.06, "square", 0.06, this.now, 520);
  }

  // ---------- music ----------
  startMusic() {
    if (!this.ctx || this.musicTimer !== null) return;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.musicTimer = window.setInterval(() => this.scheduler(), 30);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduler() {
    const ctx = this.ctx;
    if (!ctx) return;
    const tempo = this.intensity > 0 ? 146 : 128;
    const stepDur = 60 / tempo / 4;
    // if the tab was suspended for a while, don't try to catch up
    if (this.nextNoteTime < ctx.currentTime - 0.3) this.nextNoteTime = ctx.currentTime + 0.05;
    while (this.nextNoteTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextNoteTime);
      this.nextNoteTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private playStep(s: number, at: number) {
    const bus = this.musicBus;
    if (!bus) return;
    const bar = Math.floor(s / 16) % 4;
    const i = s % 16;
    const root = ROOTS[bar];
    const third = THIRDS[bar];
    const boss = this.intensity > 0;

    // kick
    if (i % 4 === 0) this.osc(bus, 150, 0.13, "sine", 0.9, at, 42);
    // snare
    if (i === 4 || i === 12) this.noise(bus, 0.12, 0.35, at, "highpass", 1800, 900);
    // hats
    if (boss || i % 2 === 0) {
      this.noise(bus, 0.035, i % 4 === 2 ? 0.2 : 0.1, at, "highpass", 7000, 6000);
    }
    // bass
    if (i % 2 === 0) {
      const n = i % 8 === 6 ? root + 12 : root;
      this.osc(bus, midi(n), 0.2, "triangle", 0.55, at);
      if (boss) this.osc(bus, midi(n), 0.16, "sawtooth", 0.07, at);
    }
    // arp
    if (i % 2 === 0 || boss) {
      const tones = [0, third, 7, 12];
      const n = root + 24 + tones[ARP[i % 8]];
      this.osc(bus, midi(n), 0.11, "square", 0.075, at);
    }
    // pad note on bar start
    if (i === 0) {
      this.osc(bus, midi(root + 12), 1.6, "sine", 0.18, at);
      this.osc(bus, midi(root + 12 + third), 1.6, "sine", 0.12, at);
      this.osc(bus, midi(root + 19), 1.6, "sine", 0.12, at);
    }
  }

  destroy() {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
