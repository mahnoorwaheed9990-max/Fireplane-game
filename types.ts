export const W = 480;
export const H = 720;

export type GameState = "menu" | "playing" | "paused" | "over";
export type EnemyType = "drone" | "swooper" | "shooter" | "tank" | "boss";
export type PowerType = "weapon" | "shield" | "bomb" | "life";

export interface Player {
  x: number;
  y: number;
  prevX: number;
  tilt: number;
  alive: boolean;
  lives: number;
  inv: number; // invulnerability seconds
  shield: number; // shield seconds
  weapon: number; // 1..5
  fireCd: number;
  volley: number;
  bombs: number;
  bombCd: number;
}

export interface Enemy {
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  age: number;
  baseX: number;
  amp: number;
  seed: number;
  fireCd: number;
  burst: number;
  flash: number;
  score: number;
  state: number;
  timer: number;
  dir: number;
  targetY: number;
  angle: number;
  extra: number;
  cd2: number;
  cd3: number;
  spin: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  friendly: boolean;
  kind: "laser" | "missile" | "orb" | "needle";
  age: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: "spark" | "smoke" | "ring" | "debris";
  drag: number;
  rot: number;
  vrot: number;
}

export interface PowerUp {
  x: number;
  y: number;
  type: PowerType;
  age: number;
  baseX: number;
}

export interface Star {
  x: number;
  y: number;
  layer: number;
  size: number;
  phase: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface GameResult {
  score: number;
  wave: number;
  best: number;
  isBest: boolean;
  kills: number;
}

export interface HudSnapshot {
  bombs: number;
  lives: number;
}

export interface EngineCallbacks {
  onState: (state: GameState) => void;
  onOver: (result: GameResult) => void;
  onHud: (hud: HudSnapshot) => void;
  onMute: (muted: boolean) => void;
}
