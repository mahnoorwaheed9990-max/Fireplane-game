import { AudioEngine } from "./audio";
import {
  POWER_COLORS,
  drawEnemy,
  drawGlow,
  drawMiniShip,
  drawMissile,
  drawPlayer,
  drawPowerUp,
  drawShield,
} from "./sprites";
import {
  H,
  W,
  type Bullet,
  type EngineCallbacks,
  type Enemy,
  type EnemyType,
  type FloatText,
  type GameState,
  type Particle,
  type Player,
  type PowerType,
  type PowerUp,
  type Star,
} from "./types";

const BEST_KEY = "starfall.best.v1";
const TAU = Math.PI * 2;
const FONT = "Orbitron, ui-monospace, 'SF Mono', Menlo, Consolas, monospace";

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

interface SpawnItem {
  t: number;
  type: EnemyType;
  x: number;
  amp?: number;
  dir?: number;
  seed?: number;
}

interface Timer {
  t: number;
  fn: () => void;
}

interface Banner {
  text: string;
  sub: string;
  color: string;
  t: number;
  dur: number;
}

const DEFS: Record<EnemyType, { hp: number; r: number; score: number }> = {
  drone: { hp: 2, r: 15, score: 100 },
  swooper: { hp: 3, r: 15, score: 150 },
  shooter: { hp: 7, r: 19, score: 300 },
  tank: { hp: 22, r: 28, score: 700 },
  boss: { hp: 100, r: 52, score: 10000 },
};

const INTRO_TAG = "Auto-fire engaged — dodge & survive";
const WAVE_TAGS = [
  "They're getting faster",
  "Watch the crossfire",
  "Heavy armour inbound",
  "Stay sharp, pilot",
];

function loadBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(v: number) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* ignore */
  }
}

export class Engine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: EngineCallbacks;
  readonly audio = new AudioEngine();

  state: GameState = "menu";
  private raf = 0;
  private last = 0;
  private time = 0;
  private resizeObs: ResizeObserver | null = null;

  private player!: Player;
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private powerups: PowerUp[] = [];
  private texts: FloatText[] = [];
  private stars: Star[] = [];
  private timers: Timer[] = [];

  private score = 0;
  private scoreShown = 0;
  private best = loadBest();
  private kills = 0;
  private wave = 0;
  private combo = 0;
  private comboTimer = 0;
  private killsSinceDrop = 0;

  private spawnQueue: SpawnItem[] = [];
  private waveTime = 0;
  private waveActive = false;
  private betweenTimer = 1;
  private banner: Banner | null = null;
  private clearEnemyBullets = false;

  private shake = 0;
  private flash = 0;
  private flashColor = "#ffffff";
  private scrollY = 0;
  private starSpeed = 1;
  private nebula: HTMLCanvasElement;

  private keys = { left: false, right: false, up: false, down: false };
  private input = {
    active: false,
    touch: false,
    id: -1,
    tx: 0,
    ty: 0,
    startPX: 0,
    startPY: 0,
    startX: 0,
    startY: 0,
  };

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.cb = cb;
    this.nebula = this.makeNebula();
    this.makeStars();
    this.player = this.newPlayer();

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    canvas.addEventListener("pointerdown", this.onPointerDown);

    this.resize();
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(canvas);
    }

    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ====================================================================
  // public API
  // ====================================================================
  getBest() {
    return this.best;
  }

  start() {
    this.audio.unlock();
    this.audio.resume();
    this.audio.click();
    this.resetGame();
    this.audio.intensity = 0;
    this.audio.stopMusic();
    this.audio.startMusic();
    this.setState("playing");
    this.emitHud();
  }

  pause() {
    if (this.state !== "playing") return;
    this.setState("paused");
    this.audio.click();
    this.audio.suspend();
    this.keys = { left: false, right: false, up: false, down: false };
  }

  resume() {
    if (this.state !== "paused") return;
    this.audio.resume();
    this.setState("playing");
  }

  togglePause() {
    if (this.state === "playing") this.pause();
    else if (this.state === "paused") this.resume();
  }

  toMenu() {
    this.audio.resume();
    this.audio.stopMusic();
    this.resetGame();
    this.player.alive = false;
    this.setState("menu");
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.cb.onMute(this.audio.muted);
  }

  isMuted() {
    return this.audio.muted;
  }

  bomb() {
    if (this.state !== "playing") return;
    const p = this.player;
    if (!p.alive || p.bombs <= 0 || p.bombCd > 0) return;
    p.bombs--;
    p.bombCd = 0.7;
    p.inv = Math.max(p.inv, 1.8);
    this.emitHud();
    this.audio.bomb();
    this.shake = Math.max(this.shake, 26);
    this.setFlash(0.85, "#ffd9a0");
    this.ring(p.x, p.y, 720, "#ffb340", 0.95, 5);
    this.ring(p.x, p.y, 560, "#ffffff", 0.75, 3);
    this.ring(p.x, p.y, 380, "#38e1ff", 0.6, 3);

    let converted = 0;
    for (const b of this.bullets) {
      if (b.friendly) continue;
      converted++;
      this.spark(b.x, b.y, 3, "#ffd23f", 120, 0.5);
    }
    this.bullets = this.bullets.filter((b) => b.friendly);
    if (converted > 0) {
      this.score += converted * 5;
    }
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.y < -20) continue;
      this.damageEnemy(e, e.type === "boss" ? 24 : 40);
    }
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.resizeObs?.disconnect();
    this.audio.destroy();
  }

  // ====================================================================
  // setup helpers
  // ====================================================================
  private setState(s: GameState) {
    this.state = s;
    this.canvas.style.cursor = s === "playing" ? "none" : "default";
    this.cb.onState(s);
  }

  private emitHud() {
    this.cb.onHud({ bombs: this.player.bombs, lives: this.player.lives });
  }

  private newPlayer(): Player {
    return {
      x: W / 2,
      y: H - 120,
      prevX: W / 2,
      tilt: 0,
      alive: true,
      lives: 3,
      inv: 1.5,
      shield: 0,
      weapon: 1,
      fireCd: 0,
      volley: 0,
      bombs: 2,
      bombCd: 0,
    };
  }

  private resetGame() {
    this.player = this.newPlayer();
    this.enemies = [];
    this.bullets = [];
    this.particles = [];
    this.powerups = [];
    this.texts = [];
    this.timers = [];
    this.spawnQueue = [];
    this.score = 0;
    this.scoreShown = 0;
    this.kills = 0;
    this.wave = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.killsSinceDrop = 0;
    this.waveActive = false;
    this.waveTime = 0;
    this.betweenTimer = 1.1;
    this.banner = null;
    this.shake = 0;
    this.flash = 0;
    this.clearEnemyBullets = false;
    this.input.active = false;
    this.input.id = -1;
    this.keys = { left: false, right: false, up: false, down: false };
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = this.canvas.clientWidth || W;
    const pw = clamp(Math.round(cw * dpr), 320, 1200);
    const ph = Math.round((pw * H) / W);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  private makeStars() {
    const layers = [
      { n: 46, size: 1 },
      { n: 30, size: 1.6 },
      { n: 16, size: 2.2 },
    ];
    this.stars = [];
    layers.forEach((l, i) => {
      for (let k = 0; k < l.n; k++) {
        this.stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          layer: i,
          size: l.size,
          phase: Math.random() * TAU,
        });
      }
    });
  }

  private makeNebula(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d")!;
    const blobs: Array<[number, number, number, string]> = [
      [90, 140, 260, "rgba(110,60,230,0.20)"],
      [400, 330, 300, "rgba(20,160,230,0.14)"],
      [160, 560, 280, "rgba(220,50,150,0.14)"],
      [420, 660, 220, "rgba(90,70,230,0.18)"],
      [240, 30, 200, "rgba(30,200,200,0.10)"],
    ];
    for (const dy of [-H, 0, H]) {
      for (const [x, y, r, col] of blobs) {
        const gr = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
        gr.addColorStop(0, col);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.fillRect(0, 0, W, H);
      }
    }
    return c;
  }

  // ====================================================================
  // input
  // ====================================================================
  private onKeyDown = (e: KeyboardEvent) => {
    if (this.state === "playing" || this.state === "paused") {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
    }
    switch (e.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = true;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = true;
        break;
      case "ArrowUp":
      case "KeyW":
        this.keys.up = true;
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = true;
        break;
      case "Space":
      case "KeyB":
        if (!e.repeat) this.bomb();
        break;
      case "KeyP":
      case "Escape":
        if (!e.repeat) this.togglePause();
        break;
      case "KeyM":
        if (!e.repeat) this.toggleMute();
        break;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === "Space" && (this.state === "playing" || this.state === "paused")) e.preventDefault();
    switch (e.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = false;
        break;
      case "ArrowUp":
      case "KeyW":
        this.keys.up = false;
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = false;
        break;
    }
  };

  private toLogical(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.state !== "playing" || e.pointerType === "mouse") return;
    const p = this.toLogical(e);
    const inp = this.input;
    inp.touch = true;
    inp.active = true;
    inp.id = e.pointerId;
    inp.startPX = p.x;
    inp.startPY = p.y;
    inp.startX = this.player.x;
    inp.startY = this.player.y;
    inp.tx = this.player.x;
    inp.ty = this.player.y;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.state !== "playing") return;
    const p = this.toLogical(e);
    const inp = this.input;
    if (e.pointerType === "mouse") {
      inp.touch = false;
      inp.active = true;
      inp.tx = p.x;
      inp.ty = p.y;
    } else if (e.pointerId === inp.id) {
      inp.tx = inp.startX + (p.x - inp.startPX) * 1.2;
      inp.ty = inp.startY + (p.y - inp.startPY) * 1.2;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.input.id) {
      this.input.id = -1;
      this.input.active = false;
    }
  };

  private onBlur = () => {
    this.keys = { left: false, right: false, up: false, down: false };
    if (this.state === "playing") this.pause();
  };

  private onVisibility = () => {
    if (document.hidden && this.state === "playing") this.pause();
  };

  // ====================================================================
  // main loop
  // ====================================================================
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0.001;
    if (dt > 0.05) dt = 0.05;
    this.time += dt;

    this.updateBackground(dt);
    if (this.state === "playing") this.update(dt);
    else if (this.state === "over") this.updateEffects(dt);
    this.render();
  };

  private get mult() {
    return Math.min(8, 1 + Math.floor(this.combo / 6));
  }

  private update(dt: number) {
    // delayed callbacks
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) {
        this.timers.splice(i, 1);
        tm.fn();
        if (this.state !== "playing") return;
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    this.scoreShown += (this.score - this.scoreShown) * Math.min(1, 10 * dt);

    this.updatePlayer(dt);
    this.updateWaves(dt);

    // enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.hp > 0) this.updateEnemy(e, dt);
    }

    this.updateBullets(dt);
    this.updatePowerups(dt);
    this.updateEffects(dt);

    this.enemies = this.enemies.filter((e) => e.hp > 0);
    if (this.clearEnemyBullets) {
      for (const b of this.bullets) if (!b.friendly) this.spark(b.x, b.y, 2, "#ffd23f", 90, 0.5);
      this.bullets = this.bullets.filter((b) => b.friendly);
      this.clearEnemyBullets = false;
    }
  }

  // ---------------------------------------------------------------- player
  private updatePlayer(dt: number) {
    const p = this.player;
    if (p.inv > 0) p.inv -= dt;
    if (p.shield > 0) p.shield -= dt;
    if (p.bombCd > 0) p.bombCd -= dt;
    if (!p.alive) return;

    const k = this.keys;
    const ax = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const ay = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    p.prevX = p.x;
    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      const speed = 380;
      p.x += (ax / len) * speed * dt;
      p.y += (ay / len) * speed * dt;
      this.input.active = this.input.touch ? this.input.active : false;
    } else if (this.input.active) {
      const f = Math.min(1, (this.input.touch ? 22 : 16) * dt);
      p.x += (this.input.tx - p.x) * f;
      p.y += (this.input.ty - p.y) * f;
    }
    p.x = clamp(p.x, 24, W - 24);
    p.y = clamp(p.y, 96, H - 40);

    const vx = (p.x - p.prevX) / dt;
    p.tilt += (clamp(vx / 380, -1, 1) - p.tilt) * Math.min(1, 12 * dt);

    // engine trail
    if (Math.random() < 0.7) {
      this.particles.push({
        x: p.x + rand(-3, 3),
        y: p.y + 22,
        vx: rand(-14, 14),
        vy: rand(120, 200),
        life: 0.3,
        maxLife: 0.3,
        size: rand(3, 5),
        color: "#38e1ff",
        kind: "spark",
        drag: 1,
        rot: 0,
        vrot: 0,
      });
    }

    // firing (auto)
    p.fireCd -= dt;
    if (p.fireCd <= 0) {
      this.firePlayer();
    }
  }

  private laser(x: number, y: number, angle: number, dmg = 1) {
    this.bullets.push({
      x,
      y,
      vx: Math.sin(angle) * 840,
      vy: -Math.cos(angle) * 840,
      r: 5,
      dmg,
      friendly: true,
      kind: "laser",
      age: 0,
    });
  }

  private firePlayer() {
    const p = this.player;
    const y = p.y - 20;
    const x = p.x;
    switch (p.weapon) {
      case 1:
        this.laser(x, y, 0);
        p.fireCd = 0.17;
        break;
      case 2:
        this.laser(x - 9, y, 0);
        this.laser(x + 9, y, 0);
        p.fireCd = 0.16;
        break;
      case 3:
        this.laser(x, y - 4, 0);
        this.laser(x - 12, y, -0.1);
        this.laser(x + 12, y, 0.1);
        p.fireCd = 0.155;
        break;
      case 4:
        this.laser(x - 8, y, 0);
        this.laser(x + 8, y, 0);
        this.laser(x - 16, y + 4, -0.16);
        this.laser(x + 16, y + 4, 0.16);
        p.fireCd = 0.145;
        break;
      default:
        this.laser(x - 7, y - 2, 0);
        this.laser(x + 7, y - 2, 0);
        this.laser(x - 15, y + 3, -0.13);
        this.laser(x + 15, y + 3, 0.13);
        this.laser(x - 22, y + 8, -0.28);
        this.laser(x + 22, y + 8, 0.28);
        p.fireCd = 0.135;
        if (p.volley % 3 === 0) {
          for (const s of [-1, 1]) {
            this.bullets.push({
              x: x + s * 24,
              y: p.y + 6,
              vx: s * 60,
              vy: -220,
              r: 6,
              dmg: 3,
              friendly: true,
              kind: "missile",
              age: 0,
            });
          }
        }
        break;
    }
    p.volley++;
    this.audio.shoot(p.weapon);
  }

  private hurtPlayer() {
    const p = this.player;
    if (!p.alive || p.inv > 0 || p.shield > 0) return;
    p.lives--;
    p.weapon = Math.max(1, p.weapon - 1);
    this.combo = 0;
    this.comboTimer = 0;
    this.audio.hurt();
    this.shake = Math.max(this.shake, 20);
    this.setFlash(0.55, "#ff3d5a");
    this.explosion(p.x, p.y, 1.2, "#38e1ff");
    this.emitHud();

    // clear bullets close by so the player is not insta-hit again
    this.bullets = this.bullets.filter((b) => b.friendly || Math.hypot(b.x - p.x, b.y - p.y) > 150);

    if (p.lives <= 0) {
      p.alive = false;
      p.lives = 0;
      this.emitHud();
      this.explosion(p.x, p.y, 2.4, "#38e1ff");
      this.audio.explode(2);
      this.later(0.35, () => this.explosion(p.x + rand(-16, 16), p.y + rand(-16, 16), 1.6, "#ffffff"));
      this.later(1.5, () => this.finish());
    } else {
      p.inv = 2.4;
    }
  }

  private finish() {
    if (this.state === "over") return;
    const isBest = this.score > this.best;
    if (isBest) {
      this.best = this.score;
      saveBest(this.best);
    }
    this.audio.stopMusic();
    this.audio.gameOver();
    this.scoreShown = this.score;
    this.setState("over");
    this.cb.onOver({ score: this.score, wave: this.wave, best: this.best, isBest, kills: this.kills });
  }

  // ---------------------------------------------------------------- waves
  private startWave(n: number) {
    this.wave = n;
    this.spawnQueue = this.buildWave(n);
    this.waveTime = 0;
    this.waveActive = true;
    const isBoss = n % 5 === 0;
    if (isBoss) {
      this.banner = { text: "WARNING", sub: "BOSS APPROACHING", color: "#ff3d5a", t: 0, dur: 3 };
      this.audio.bossWarning();
    } else {
      this.banner = {
        text: `WAVE ${n}`,
        sub: n === 1 ? INTRO_TAG : WAVE_TAGS[(n - 2) % WAVE_TAGS.length],
        color: "#38e1ff",
        t: 0,
        dur: 2.4,
      };
      this.audio.waveStart();
    }
  }

  private buildWave(n: number): SpawnItem[] {
    const q: SpawnItem[] = [];
    if (n % 5 === 0) {
      q.push({ t: 3.2, type: "boss", x: W / 2 });
      return q;
    }

    const line = (t: number, count: number) => {
      const gap = (W - 110) / (count - 1);
      for (let i = 0; i < count; i++) q.push({ t, type: "drone", x: 55 + i * gap, amp: 0 });
    };
    const vee = (t: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const k = Math.ceil(i / 2);
        const off = i % 2 === 1 ? k : -k;
        q.push({ t: t + k * 0.3, type: "drone", x: W / 2 + off * 46, amp: 0 });
      }
    };
    const snake = (t: number, count: number) => {
      const side = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < count; i++) {
        q.push({ t: t + i * 0.34, type: "drone", x: W / 2 + side * 20, amp: 150, seed: 0 });
      }
    };
    const swoopers = (t: number, count: number) => {
      const side = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < count; i++) {
        q.push({ t: t + i * 0.42, type: "swooper", x: side < 0 ? 80 : W - 80, dir: side < 0 ? 1 : -1 });
      }
    };
    const shooters = (t: number, count: number) => {
      const xs = count === 1 ? [W / 2] : count === 2 ? [130, W - 130] : [85, W / 2, W - 85];
      xs.forEach((x, i) => q.push({ t: t + i * 0.25, type: "shooter", x }));
    };
    const tank = (t: number) => q.push({ t, type: "tank", x: rand(110, W - 110) });

    type Pat = { min: number; cost: number; dur: number; run: (t: number) => void };
    const pats: Pat[] = [
      { min: 1, cost: 5, dur: 2.4, run: (t) => line(t, 5) },
      { min: 1, cost: 5, dur: 2.8, run: (t) => vee(t, 5) },
      { min: 1, cost: 6, dur: 3.6, run: (t) => snake(t, 6) },
      { min: 2, cost: 7, dur: 3.6, run: (t) => swoopers(t, 5) },
      { min: 3, cost: 8, dur: 3.4, run: (t) => shooters(t, 2) },
      { min: 3, cost: 5, dur: 3.0, run: (t) => shooters(t, 1) },
      { min: 4, cost: 12, dur: 3.6, run: (t) => tank(t) },
      { min: 6, cost: 11, dur: 3.6, run: (t) => shooters(t, 3) },
      { min: 7, cost: 8, dur: 2.4, run: (t) => line(t, 7) },
    ];

    let t = 1.8;
    let budget = 7 + n * 2.6;
    const squeeze = 1 - Math.min(0.4, n * 0.03);
    let guard = 0;
    while (budget > 0 && guard++ < 40) {
      const avail = pats.filter((pt) => pt.min <= n && pt.cost <= budget + 4);
      if (avail.length === 0) break;
      const pt = pick(avail);
      pt.run(t);
      budget -= pt.cost;
      t += pt.dur * squeeze;
    }
    q.sort((a, b) => a.t - b.t);
    return q;
  }

  private updateWaves(dt: number) {
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.dur) this.banner = null;
    }

    if (this.waveActive) {
      this.waveTime += dt;
      while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveTime) {
        const s = this.spawnQueue.shift()!;
        this.spawn(s.type, s.x, { amp: s.amp, dir: s.dir, seed: s.seed });
      }
      if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
        this.waveActive = false;
        this.betweenTimer = 2.6;
        const bonus = this.wave * 250;
        this.score += bonus;
        this.text(W / 2, H * 0.42, `WAVE CLEAR  +${bonus}`, "#4ade80", 18, 1.8);
        if (this.wave % 5 === 0) this.audio.intensity = 0;
      }
    } else if (this.player.alive) {
      this.betweenTimer -= dt;
      if (this.betweenTimer <= 0) this.startWave(this.wave + 1);
    }
  }

  private spawn(type: EnemyType, x: number, o: { amp?: number; dir?: number; seed?: number } = {}) {
    const d = DEFS[type];
    const w = this.wave;
    const bossIdx = Math.floor(w / 5);
    const hp = type === "boss" ? 220 + 90 * bossIdx : Math.ceil(d.hp * (1 + (w - 1) * 0.07));
    const e: Enemy = {
      type,
      x,
      y: type === "boss" ? -120 : -d.r - 12,
      vx: 0,
      vy: 0,
      hp,
      maxHp: hp,
      r: d.r,
      age: 0,
      baseX: x,
      amp: o.amp ?? 0,
      seed: o.seed ?? Math.random() * TAU,
      fireCd: rand(0.8, 2),
      burst: 0,
      flash: 0,
      score: type === "boss" ? 8000 + bossIdx * 2000 : d.score,
      state: 0,
      timer: 0,
      dir: o.dir ?? (Math.random() < 0.5 ? -1 : 1),
      targetY: rand(110, 230),
      angle: 0,
      extra: 0,
      cd2: 1.2,
      cd3: 5,
      spin: 0,
    };
    this.enemies.push(e);
    if (type === "boss") this.audio.intensity = 1;
  }

  // --------------------------------------------------------------- enemies
  private shoot(x: number, y: number, angle: number, speed: number, r = 5) {
    this.bullets.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r,
      dmg: 1,
      friendly: false,
      kind: "orb",
      age: 0,
    });
  }

  private aim(x: number, y: number) {
    const p = this.player;
    if (!p.alive) return Math.PI / 2;
    return Math.atan2(p.y - y, p.x - x);
  }

  private updateEnemy(e: Enemy, dt: number) {
    e.age += dt;
    if (e.flash > 0) e.flash -= dt;
    const p = this.player;
    const bs = Math.min(290, 170 + this.wave * 6);

    switch (e.type) {
      case "drone": {
        e.y += Math.min(170, 95 + this.wave * 3) * dt;
        const ph = e.age * 2.4 + e.seed;
        e.x = clamp(e.baseX + Math.sin(ph) * e.amp, 20, W - 20);
        e.vx = Math.cos(ph) * e.amp * 2.4;
        if (this.wave >= 6 && e.y > 30 && e.y < H - 220) {
          e.fireCd -= dt;
          if (e.fireCd <= 0) {
            e.fireCd = rand(3, 5.5);
            this.shoot(e.x, e.y + 12, this.aim(e.x, e.y), bs * 0.85);
          }
        }
        break;
      }
      case "swooper": {
        e.timer += dt;
        if (e.timer > 1.1) {
          e.timer = 0;
          e.dir *= -1;
        }
        e.vx += (e.dir * 170 - e.vx) * Math.min(1, 4 * dt);
        e.x += e.vx * dt;
        e.y += (105 + this.wave * 2) * dt;
        if (e.x < 30) {
          e.x = 30;
          e.dir = 1;
        } else if (e.x > W - 30) {
          e.x = W - 30;
          e.dir = -1;
        }
        if (this.wave >= 3 && e.y > 30 && e.y < H - 240) {
          e.fireCd -= dt;
          if (e.fireCd <= 0) {
            e.fireCd = rand(2.2, 3.6);
            this.shoot(e.x, e.y + 12, this.aim(e.x, e.y), bs);
          }
        }
        break;
      }
      case "shooter": {
        if (e.state === 0) {
          e.y += 140 * dt;
          if (e.y >= e.targetY) {
            e.state = 1;
            e.timer = 0;
            e.fireCd = 0.9;
          }
        } else if (e.state === 1) {
          e.timer += dt;
          const nx = clamp(e.baseX + Math.sin(e.timer * 0.9 + e.seed) * 70, 30, W - 30);
          e.vx = (nx - e.x) / Math.max(dt, 0.001);
          e.x = nx;
          e.fireCd -= dt;
          if (e.fireCd <= 0) {
            if (e.burst > 0) {
              this.shoot(e.x, e.y + 16, this.aim(e.x, e.y), bs * 1.05);
              e.burst--;
              e.fireCd = e.burst > 0 ? 0.13 : Math.max(1.0, 2.2 - this.wave * 0.04);
            } else {
              e.burst = this.wave >= 8 ? 4 : 3;
              e.fireCd = 0;
            }
          }
          if (e.timer > 9) e.state = 2;
        } else {
          e.y -= 150 * dt;
          if (e.y < -50) e.hp = 0; // leaves silently
        }
        break;
      }
      case "tank": {
        e.y += 40 * dt;
        e.angle += dt * 1.6;
        if (e.y > 40 && e.y < H - 120) {
          e.fireCd -= dt;
          if (e.fireCd <= 0) {
            e.fireCd = Math.max(1.4, 2.6 - this.wave * 0.05);
            const n = 10;
            for (let i = 0; i < n; i++) this.shoot(e.x, e.y, e.angle + (i / n) * TAU, bs * 0.72);
            this.audio.hit();
            this.later(0.55, () => {
              if (e.hp > 0) {
                const a = this.aim(e.x, e.y);
                for (let i = -1; i <= 1; i++) this.shoot(e.x, e.y + 10, a + i * 0.16, bs * 1.1);
              }
            });
          }
        }
        break;
      }
      case "boss":
        this.updateBoss(e, dt);
        break;
    }

    // despawn off the bottom
    if (e.type !== "boss" && e.y > H + 70) {
      e.hp = 0;
      return;
    }

    // body collision with player
    if (p.alive && e.hp > 0) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < e.r + 9) {
        if (p.shield > 0) {
          this.damageEnemy(e, (e.type === "boss" ? 10 : 45) * dt);
        } else if (p.inv <= 0) {
          this.hurtPlayer();
          if (e.type !== "boss") this.damageEnemy(e, 8);
        }
      }
    }
  }

  private updateBoss(e: Enemy, dt: number) {
    e.angle += dt * 1.2;
    if (e.state === 0) {
      e.y += 90 * dt;
      if (e.y >= 152) {
        e.y = 152;
        e.state = 1;
        e.timer = 0;
        e.extra = 1;
      }
      return;
    }
    e.timer += dt;
    e.x = W / 2 + Math.sin(e.timer * 0.7) * 128;
    e.y = 152 + Math.sin(e.timer * 1.3) * 12;

    const frac = e.hp / e.maxHp;
    const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (phase !== e.extra) {
      e.extra = phase;
      this.shake = Math.max(this.shake, 22);
      this.ring(e.x, e.y, 360, phase === 2 ? "#ffd23f" : "#ff3d5a", 0.8, 4);
      this.explosion(e.x, e.y + 10, 1.8, "#8b5cf6");
      this.audio.explode(2);
      this.clearEnemyBullets = true;
      e.fireCd = 1.4;
      e.cd2 = 1;
      this.banner = {
        text: phase === 2 ? "PHASE 2" : "FINAL PHASE",
        sub: phase === 2 ? "The core is overheating" : "It's going all out!",
        color: phase === 2 ? "#ffd23f" : "#ff3d5a",
        t: 0,
        dur: 2,
      };
    }

    const bsp = 165 + Math.floor(this.wave / 5) * 10;
    const oy = e.y + 40;

    // aimed fans
    e.fireCd -= dt;
    if (e.fireCd <= 0) {
      e.fireCd = phase === 1 ? 1.5 : phase === 2 ? 2.3 : 1.9;
      const n = phase === 3 ? 7 : 5;
      const a = this.aim(e.x, oy);
      for (let i = 0; i < n; i++) {
        this.shoot(e.x, oy, a + (i - (n - 1) / 2) * 0.2, bsp * 1.15, 5.5);
      }
    }

    // secondary pattern
    e.cd2 -= dt;
    if (phase === 1) {
      if (e.cd2 <= 0) {
        e.cd2 = 0.6;
        for (const s of [-1, 1]) this.shoot(e.x + s * 76, e.y + 14, Math.PI / 2, bsp * 1.1);
      }
    } else if (e.cd2 <= 0) {
      e.cd2 = phase === 2 ? 0.12 : 0.13;
      e.spin += phase === 2 ? 0.24 : 0.21;
      this.shoot(e.x, e.y + 8, e.spin, bsp * 0.95);
      if (phase === 3) this.shoot(e.x, e.y + 8, e.spin + Math.PI, bsp * 0.95);
    }

    // reinforcements
    if (phase === 3) {
      e.cd3 -= dt;
      if (e.cd3 <= 0) {
        e.cd3 = 6.5;
        for (const s of [-1, 1]) this.spawn("drone", clamp(e.x + s * 70, 40, W - 40), { amp: 0 });
        const last = this.enemies[this.enemies.length - 1];
        const prev = this.enemies[this.enemies.length - 2];
        if (last) last.y = e.y + 30;
        if (prev) prev.y = e.y + 30;
      }
    }
  }

  private damageEnemy(e: Enemy, dmg: number) {
    if (e.hp <= 0) return;
    if (e.type === "boss" && e.state === 0) return;
    e.hp -= dmg;
    e.flash = 0.07;
    this.audio.hit();
    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy) {
    const m = this.mult;
    const pts = e.score * m;
    this.score += pts;
    this.kills++;
    this.combo++;
    this.comboTimer = 2.6;
    const col: Record<EnemyType, string> = {
      drone: "#ff3d81",
      swooper: "#ff9f1c",
      shooter: "#8b5cf6",
      tank: "#22c55e",
      boss: "#8b5cf6",
    };
    const size = e.type === "boss" ? 3.2 : e.r / 15;
    this.explosion(e.x, e.y, size, col[e.type]);
    this.audio.explode(Math.min(2, size));
    this.shake = Math.max(this.shake, e.type === "tank" ? 9 : e.type === "boss" ? 34 : 3);
    this.text(
      e.x,
      e.y - e.r,
      `+${pts}`,
      m > 1 ? "#ffd23f" : "#ffffff",
      e.score >= 300 ? 16 : 12,
      0.9,
    );

    if (e.type === "boss") {
      this.audio.intensity = 0;
      this.setFlash(0.9, "#ffffff");
      this.clearEnemyBullets = true;
      for (let i = 0; i < 14; i++) {
        this.later(i * 0.11, () => {
          this.explosion(e.x + rand(-80, 80), e.y + rand(-40, 50), rand(1.2, 2.6), pick(["#8b5cf6", "#ffd23f", "#ff3d5a"]));
          this.audio.explode(2);
          this.shake = Math.max(this.shake, 16);
        });
      }
      const types: PowerType[] = ["weapon", "shield", "bomb"];
      types.forEach((t, i) => this.spawnPower(e.x + (i - 1) * 50, e.y + 10, t));
      this.banner = { text: "BOSS DESTROYED", sub: `+${pts} points`, color: "#4ade80", t: 0, dur: 2.6 };
      // kill escorts
      for (const o of this.enemies) {
        if (o !== e && o.hp > 0) {
          o.hp = 0;
          this.explosion(o.x, o.y, 1, "#ff3d81");
        }
      }
    } else {
      this.dropFor(e);
    }
  }

  // ---------------------------------------------------------------- loot
  private dropFor(e: Enemy) {
    const base: Record<EnemyType, number> = { drone: 0.05, swooper: 0.07, shooter: 0.2, tank: 0.6, boss: 1 };
    this.killsSinceDrop++;
    if (Math.random() < base[e.type] + this.killsSinceDrop * 0.008) {
      this.killsSinceDrop = 0;
      this.spawnPower(e.x, e.y, this.pickPowerType());
    }
  }

  private pickPowerType(): PowerType {
    const p = this.player;
    const table: Array<[PowerType, number]> = [
      ["weapon", p.weapon < 5 ? 40 : 6],
      ["shield", 22],
      ["bomb", p.bombs < 5 ? 18 : 3],
      ["life", p.lives >= 5 ? 0 : p.lives <= 1 ? 18 : 8],
    ];
    const total = table.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * total;
    for (const [t, w] of table) {
      r -= w;
      if (r <= 0) return t;
    }
    return "weapon";
  }

  private spawnPower(x: number, y: number, type: PowerType) {
    this.powerups.push({ x, y, type, age: 0, baseX: x });
  }

  private collect(pu: PowerUp) {
    const p = this.player;
    const col = POWER_COLORS[pu.type];
    this.score += 50;
    this.ring(pu.x, pu.y, 50, col, 0.4, 2);
    switch (pu.type) {
      case "weapon":
        if (p.weapon < 5) {
          p.weapon++;
          this.text(p.x, p.y - 40, p.weapon === 5 ? "MAX POWER!" : "WEAPON UP", col, 15, 1.2);
          this.audio.powerUp();
        } else {
          this.score += 1000;
          this.text(p.x, p.y - 40, "+1000", col, 15, 1.2);
          this.audio.pickup();
        }
        break;
      case "shield":
        p.shield = Math.min(14, p.shield + 10);
        this.text(p.x, p.y - 40, "SHIELD", col, 15, 1.2);
        this.audio.pickup();
        break;
      case "bomb":
        if (p.bombs < 5) p.bombs++;
        else this.score += 500;
        this.text(p.x, p.y - 40, "BOMB +1", col, 15, 1.2);
        this.audio.pickup();
        this.emitHud();
        break;
      case "life":
        if (p.lives < 5) p.lives++;
        else this.score += 1000;
        this.text(p.x, p.y - 40, "EXTRA LIFE", col, 15, 1.2);
        this.audio.powerUp();
        this.emitHud();
        break;
    }
  }

  private updatePowerups(dt: number) {
    const p = this.player;
    let j = 0;
    for (let i = 0; i < this.powerups.length; i++) {
      const pu = this.powerups[i];
      pu.age += dt;
      pu.y += 70 * dt;
      pu.baseX = clamp(pu.baseX, 24, W - 24);
      pu.x = pu.baseX + Math.sin(pu.age * 2.5) * 16;
      let keep = pu.y < H + 30;
      if (p.alive && keep) {
        const dx = p.x - pu.x;
        const dy = p.y - pu.y;
        const d = Math.hypot(dx, dy);
        if (d < 120) {
          const sp = 300 * dt;
          pu.baseX += (dx / d) * sp;
          pu.y += (dy / d) * sp;
        }
        if (d < 28) {
          this.collect(pu);
          keep = false;
        }
      }
      if (keep) this.powerups[j++] = pu;
    }
    this.powerups.length = j;
  }

  // --------------------------------------------------------------- bullets
  private updateBullets(dt: number) {
    const p = this.player;
    const bullets = this.bullets;
    let j = 0;
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      b.age += dt;

      if (b.kind === "missile") this.steerMissile(b, dt);

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let alive = b.x > -40 && b.x < W + 40 && b.y > -50 && b.y < H + 50;

      if (alive) {
        if (b.friendly) {
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            const dx = b.x - e.x;
            const dy = b.y - e.y;
            const rr = b.r + e.r;
            if (dx * dx + dy * dy < rr * rr) {
              if (b.kind === "missile") {
                this.explosion(b.x, b.y, 0.7, "#ffb340");
                this.audio.explode(0.4);
              } else {
                this.spark(b.x, b.y, 3, "#9fefff", 140, 0.25);
              }
              this.damageEnemy(e, b.dmg);
              alive = false;
              break;
            }
          }
        } else if (p.alive) {
          const dx = b.x - p.x;
          const dy = b.y - p.y;
          const rr = 5 + b.r - 1;
          if (dx * dx + dy * dy < rr * rr) {
            if (p.shield > 0) {
              this.spark(b.x, b.y, 4, "#6fc3ff", 160, 0.35);
              alive = false;
            } else if (p.inv <= 0) {
              this.hurtPlayer();
              alive = false;
            }
          }
        }
      }
      if (alive) bullets[j++] = b;
    }
    bullets.length = j;
  }

  private steerMissile(b: Bullet, dt: number) {
    let target: Enemy | null = null;
    let bd = 1e9;
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.y < -10) continue;
      const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
      if (d < bd) {
        bd = d;
        target = e;
      }
    }
    let speed = Math.hypot(b.vx, b.vy);
    speed = Math.min(560, speed + 620 * dt);
    let cur = Math.atan2(b.vy, b.vx);
    if (target) {
      const want = Math.atan2(target.y - b.y, target.x - b.x);
      let diff = want - cur;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      const maxTurn = 6 * dt;
      cur += clamp(diff, -maxTurn, maxTurn);
    } else {
      const want = -Math.PI / 2;
      let diff = want - cur;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      cur += clamp(diff, -3 * dt, 3 * dt);
    }
    b.vx = Math.cos(cur) * speed;
    b.vy = Math.sin(cur) * speed;
    if (Math.random() < 0.8) {
      this.particles.push({
        x: b.x - b.vx * 0.012,
        y: b.y - b.vy * 0.012,
        vx: rand(-12, 12),
        vy: rand(-12, 12),
        life: 0.35,
        maxLife: 0.35,
        size: rand(2, 3.6),
        color: "#ffb340",
        kind: "spark",
        drag: 2,
        rot: 0,
        vrot: 0,
      });
    }
  }

  // -------------------------------------------------------------- effects
  private later(t: number, fn: () => void) {
    this.timers.push({ t, fn });
  }

  private setFlash(a: number, color: string) {
    this.flash = Math.max(this.flash, a);
    this.flashColor = color;
  }

  private text(x: number, y: number, text: string, color: string, size = 13, life = 1) {
    this.texts.push({ x: clamp(x, 50, W - 50), y, text, color, life, maxLife: life, size });
  }

  private spark(x: number, y: number, n: number, color: string, speed: number, life: number) {
    if (this.particles.length > 900) return;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(0.3, 1) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: rand(0.5, 1) * life,
        maxLife: life,
        size: rand(2, 4),
        color,
        kind: "spark",
        drag: 3,
        rot: 0,
        vrot: 0,
      });
    }
  }

  private ring(x: number, y: number, radius: number, color: string, life: number, width = 3) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life,
      maxLife: life,
      size: radius,
      color,
      kind: "ring",
      drag: 0,
      rot: width,
      vrot: 0,
    });
  }

  private explosion(x: number, y: number, size = 1, tint = "#ff7a3f") {
    if (this.particles.length > 900) size = Math.min(size, 0.6);
    const n = Math.floor(10 + size * 12);
    const colors = ["#ffd23f", "#ff7a3f", "#ff3d5a", "#ffffff"];
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(40, 230) * (0.6 + size * 0.4);
      const life = rand(0.3, 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: rand(2.5, 5.5) * (0.7 + size * 0.3),
        color: pick(colors),
        kind: "spark",
        drag: 2.4,
        rot: 0,
        vrot: 0,
      });
    }
    for (let i = 0; i < Math.ceil(size * 2.5); i++) {
      const life = rand(0.7, 1.3);
      this.particles.push({
        x: x + rand(-8, 8) * size,
        y: y + rand(-8, 8) * size,
        vx: rand(-30, 30),
        vy: rand(-30, 30),
        life,
        maxLife: life,
        size: rand(8, 15) * (0.6 + size * 0.4),
        color: "#8b93b8",
        kind: "smoke",
        drag: 1.4,
        rot: 0,
        vrot: 0,
      });
    }
    const nd = 3 + Math.floor(size * 3);
    for (let i = 0; i < nd; i++) {
      const a = rand(0, TAU);
      const sp = rand(60, 220);
      const life = rand(0.6, 1.2);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: rand(2, 4.5),
        color: tint,
        kind: "debris",
        drag: 1.2,
        rot: rand(0, TAU),
        vrot: rand(-10, 10),
      });
    }
    this.ring(x, y, 28 + size * 26, tint, 0.4 + size * 0.1, 3);
  }

  private updateEffects(dt: number) {
    // particles
    let j = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const q = this.particles[i];
      q.life -= dt;
      if (q.life <= 0) continue;
      if (q.kind !== "ring") {
        const damp = 1 / (1 + q.drag * dt);
        q.vx *= damp;
        q.vy *= damp;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.rot += q.vrot * dt;
      }
      this.particles[j++] = q;
    }
    this.particles.length = j;

    // floating text
    j = 0;
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) continue;
      t.y -= 34 * dt;
      this.texts[j++] = t;
    }
    this.texts.length = j;

    this.shake = Math.max(0, this.shake - this.shake * 7 * dt - 6 * dt);
    this.flash = Math.max(0, this.flash - dt * 1.8);
  }

  private updateBackground(dt: number) {
    const target = this.state === "playing" ? 1 : this.state === "paused" ? 0 : 0.5;
    this.starSpeed += (target - this.starSpeed) * Math.min(1, 3 * dt);
    const sp = this.starSpeed;
    this.scrollY += 40 * dt * sp;
    for (const s of this.stars) {
      const v = [18, 48, 110][s.layer] * sp;
      s.y += v * dt;
      if (s.y > H + 4) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    }
  }

  // ====================================================================
  // rendering
  // ====================================================================
  private render() {
    const ctx = this.ctx;
    const s = this.canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    this.drawBackground(ctx);
    if (this.state === "menu") return;

    ctx.save();
    if (this.shake > 0.4 && this.state !== "paused") {
      ctx.translate(rand(-this.shake, this.shake) * 0.5, rand(-this.shake, this.shake) * 0.5);
    }

    for (const pu of this.powerups) drawPowerUp(ctx, pu, this.time);
    for (const e of this.enemies) drawEnemy(ctx, e, this.time);
    const p = this.player;
    if (p.alive) {
      drawPlayer(ctx, p, this.time);
      if (p.shield > 0) drawShield(ctx, p, this.time);
    }
    this.drawBullets(ctx);
    this.drawParticles(ctx);
    this.drawTexts(ctx);
    ctx.restore();

    if (this.flash > 0.01) {
      ctx.globalAlpha = Math.min(1, this.flash) * 0.6;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    this.drawHud(ctx);
  }

  private drawBackground(ctx: CanvasRenderingContext2D) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#04051a");
    g.addColorStop(0.55, "#080a26");
    g.addColorStop(1, "#0d0a2b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const off = (this.scrollY * 0.5) % H;
    ctx.drawImage(this.nebula, 0, off - H, W, H);
    ctx.drawImage(this.nebula, 0, off, W, H);

    for (const st of this.stars) {
      const tw = 0.55 + 0.45 * Math.sin(this.time * 2 + st.phase);
      ctx.globalAlpha = (0.35 + st.layer * 0.25) * tw + 0.1;
      ctx.fillStyle = st.layer === 2 ? "#cfe8ff" : "#ffffff";
      const streak = st.layer === 2 ? 2 + this.starSpeed * 5 : st.layer === 1 ? 1 + this.starSpeed * 2 : 0;
      ctx.fillRect(st.x, st.y, st.size, st.size + streak);
    }
    ctx.globalAlpha = 1;
  }

  private drawBullets(ctx: CanvasRenderingContext2D) {
    const bullets = this.bullets;
    // pass 1: glows
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const b of bullets) {
      if (b.kind === "orb") drawGlow(ctx, "#ff3d5a", b.x, b.y, b.r * 3.4, 0.95);
      else if (b.kind === "laser") drawGlow(ctx, "#38e1ff", b.x, b.y, 16, 0.8);
    }
    ctx.restore();
    // pass 2: cores
    for (const b of bullets) {
      if (b.kind === "orb") {
        ctx.fillStyle = "#fff4f0";
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.62, 0, TAU);
        ctx.fill();
      } else if (b.kind === "laser") {
        const a = Math.atan2(b.vy, b.vx) + Math.PI / 2;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(a);
        ctx.fillStyle = "#e6fbff";
        ctx.beginPath();
        ctx.roundRect(-2, -10, 4, 20, 2);
        ctx.fill();
        ctx.restore();
      } else if (b.kind === "missile") {
        drawMissile(ctx, b.x, b.y, b.vx, b.vy, this.time);
      }
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D) {
    // normal blend: smoke + debris
    for (const q of this.particles) {
      const k = q.life / q.maxLife;
      if (q.kind === "smoke") {
        ctx.globalAlpha = k * 0.3;
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size * (1 + (1 - k) * 1.5), 0, TAU);
        ctx.fill();
      } else if (q.kind === "debris") {
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.fillStyle = q.color;
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot);
        ctx.fillRect(-q.size, -q.size * 0.5, q.size * 2, q.size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    // additive: sparks + rings
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const q of this.particles) {
      const k = q.life / q.maxLife;
      if (q.kind === "spark") {
        drawGlow(ctx, q.color, q.x, q.y, q.size * 2.4 * (0.4 + k * 0.6), Math.min(1, k * 1.4));
      } else if (q.kind === "ring") {
        const prog = 1 - k;
        const r = q.size * (1 - Math.pow(1 - prog, 3));
        ctx.globalAlpha = k;
        ctx.strokeStyle = q.color;
        ctx.lineWidth = Math.max(0.5, q.rot * k);
        ctx.beginPath();
        ctx.arc(q.x, q.y, Math.max(1, r), 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawTexts(ctx: CanvasRenderingContext2D) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const t of this.texts) {
      const k = t.life / t.maxLife;
      ctx.globalAlpha = Math.min(1, k * 2.2);
      ctx.font = `800 ${t.size}px ${FONT}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(4,5,26,0.85)";
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  private drawHud(ctx: CanvasRenderingContext2D) {
    const p = this.player;
    ctx.save();
    ctx.textBaseline = "alphabetic";

    // score
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 26px ${FONT}`;
    ctx.fillText(String(Math.round(this.scoreShown)).padStart(7, "0"), 16, 36);
    ctx.fillStyle = "#7f8fb8";
    ctx.font = `500 10px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(this.best, this.score).toLocaleString()}`, 16, 52);

    // lives
    for (let i = 0; i < p.lives; i++) {
      drawMiniShip(ctx, 24 + i * 24, 72, 1.1, "#38e1ff");
    }

    // wave
    if (this.wave > 0) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#8fa3d6";
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(`WAVE ${this.wave}`, W / 2, 24);
    }

    // combo multiplier
    if (this.combo > 1 && this.comboTimer > 0) {
      const m = this.mult;
      ctx.textAlign = "right";
      ctx.fillStyle = m >= 4 ? "#ff7a3f" : "#ffd23f";
      ctx.font = `900 ${18 + Math.min(m, 6) * 1.5}px ${FONT}`;
      ctx.fillText(`x${m}`, W - 16, 84);
      ctx.fillStyle = "#7f8fb8";
      ctx.font = `500 9px ${FONT}`;
      ctx.fillText(`${this.combo} COMBO`, W - 16, 98);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(W - 76, 103, 60, 3);
      ctx.fillStyle = m >= 4 ? "#ff7a3f" : "#ffd23f";
      ctx.fillRect(W - 76, 103, 60 * clamp(this.comboTimer / 2.6, 0, 1), 3);
    }

    // weapon pips
    ctx.textAlign = "left";
    ctx.fillStyle = "#7f8fb8";
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText("PWR", 16, H - 18);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < p.weapon ? "#ffd23f" : "rgba(255,255,255,0.14)";
      ctx.fillRect(46 + i * 12, H - 26, 9, 9);
    }

    // shield bar
    if (p.shield > 0 && p.alive) {
      ctx.fillStyle = "#6fc3ff";
      ctx.font = `700 9px ${FONT}`;
      ctx.fillText("SHIELD", 16, H - 40);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(64, H - 48, 70, 6);
      ctx.fillStyle = "#3fa7ff";
      ctx.fillRect(64, H - 48, 70 * clamp(p.shield / 14, 0, 1), 6);
    }

    // boss bar
    const boss = this.enemies.find((e) => e.type === "boss" && e.hp > 0);
    if (boss) {
      const bw = 300;
      const bx = (W - bw) / 2;
      const by = 94;
      const frac = clamp(boss.hp / boss.maxHp, 0, 1);
      const col = frac > 0.66 ? "#38e1ff" : frac > 0.33 ? "#ffd23f" : "#ff3d5a";
      ctx.textAlign = "center";
      ctx.fillStyle = "#c4b5fd";
      ctx.font = `700 9px ${FONT}`;
      ctx.fillText("— BOSS —", W / 2, by - 5);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(bx, by, bw, 8);
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw * frac, 8);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 7);
    }

    // banner
    if (this.banner) {
      const b = this.banner;
      const inK = clamp(b.t / 0.35, 0, 1);
      const outK = clamp((b.dur - b.t) / 0.5, 0, 1);
      const a = Math.min(inK, outK);
      const sc = 1 + (1 - inK) * 0.35;
      ctx.save();
      ctx.translate(W / 2, H * 0.33);
      ctx.scale(sc, sc);
      ctx.globalAlpha = a;
      ctx.textAlign = "center";
      ctx.font = `900 40px ${FONT}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(4,5,26,0.8)";
      ctx.strokeText(b.text, 0, 0);
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 24;
      ctx.fillText(b.text, 0, 0);
      ctx.shadowBlur = 0;
      ctx.font = `500 13px ${FONT}`;
      ctx.fillStyle = "#c9d6f5";
      ctx.fillText(b.sub.toUpperCase(), 0, 28);
      ctx.restore();
    }

    ctx.restore();
  }
}
