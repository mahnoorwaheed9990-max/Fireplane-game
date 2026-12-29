import type { Enemy, Player, PowerType, PowerUp } from "./types";

// ---------- glow sprite cache ----------
const glowCache = new Map<string, HTMLCanvasElement>();

/** Radial glow sprite for a 6-digit hex colour (e.g. "#38e1ff"). */
function glowSprite(color: string): HTMLCanvasElement {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color + "ff");
    gr.addColorStop(0.3, color + "88");
    gr.addColorStop(0.65, color + "22");
    gr.addColorStop(1, color + "00");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
  }
  return c;
}

export function drawGlow(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  radius: number,
  alpha = 1,
) {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prev;
}

function poly(ctx: CanvasRenderingContext2D, pts: number[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function regular(ctx: CanvasRenderingContext2D, sides: number, r: number, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function additive(ctx: CanvasRenderingContext2D, fn: () => void) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  fn();
  ctx.restore();
}

// ---------- player ----------
export function drawPlayer(ctx: CanvasRenderingContext2D, p: Player, t: number) {
  if (p.inv > 0 && p.shield <= 0 && Math.floor(t * 18) % 2 === 0) return;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.tilt * 0.2);
  ctx.scale(1 - Math.abs(p.tilt) * 0.16, 1);

  // engine flame
  const f = 12 + Math.sin(t * 70) * 4 + Math.random() * 4;
  additive(ctx, () => drawGlow(ctx, "#38e1ff", 0, 22, 26, 0.75));
  ctx.fillStyle = "#38e1ff";
  poly(ctx, [-7, 15, 7, 15, 0, 15 + f + 6]);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  poly(ctx, [-3.5, 15, 3.5, 15, 0, 15 + f * 0.6]);
  ctx.fill();

  // wings (mirrored)
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    ctx.fillStyle = "#1d4ed8";
    ctx.strokeStyle = "#7cc4ff";
    ctx.lineWidth = 1.5;
    poly(ctx, [0, -8, 10, -4, 28, 14, 24, 21, 10, 14, 0, 19]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#38e1ff";
    poly(ctx, [13, 2, 22, 14, 18, 15, 10, 7]);
    ctx.fill();
    // wing-tip light
    ctx.fillStyle = s === 1 ? "#4ade80" : "#ff4d6d";
    ctx.beginPath();
    ctx.arc(26, 16, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // fuselage
  ctx.fillStyle = "#e6f1ff";
  ctx.strokeStyle = "#9fd8ff";
  ctx.lineWidth = 1;
  poly(ctx, [0, -29, 5.5, -10, 6.5, 10, 3.5, 19, -3.5, 19, -6.5, 10, -5.5, -10]);
  ctx.fill();
  ctx.stroke();

  // cockpit
  ctx.fillStyle = "#0ea5e9";
  ctx.beginPath();
  ctx.ellipse(0, -7, 3.2, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath();
  ctx.ellipse(-1, -9, 1, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // hitbox marker
  additive(ctx, () => drawGlow(ctx, "#ff3d81", 0, 3, 9, 0.9));
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 3, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawShield(ctx: CanvasRenderingContext2D, p: Player, t: number) {
  const fading = p.shield < 2;
  if (fading && Math.floor(t * 12) % 2 === 0) return;
  const pulse = 1 + Math.sin(t * 6) * 0.04;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(pulse, pulse);
  const g = ctx.createRadialGradient(0, 0, 14, 0, 0, 34);
  g.addColorStop(0, "rgba(56,167,255,0)");
  g.addColorStop(1, "rgba(56,167,255,0.38)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,210,255,0.9)";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 6]);
  ctx.lineDashOffset = -t * 40;
  ctx.beginPath();
  ctx.arc(0, 0, 33, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ---------- enemies ----------
export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number) {
  const fl = e.flash > 0;
  const c = (col: string) => (fl ? "#ffffff" : col);

  ctx.save();
  ctx.translate(e.x, e.y);

  switch (e.type) {
    case "drone": {
      ctx.rotate(-e.vx * 0.0025);
      additive(ctx, () => drawGlow(ctx, "#ff3d81", 0, 0, 30, 0.35));
      ctx.fillStyle = c("#ff3d81");
      ctx.strokeStyle = "#ffb3d1";
      ctx.lineWidth = 1.5;
      poly(ctx, [0, 17, 11, 4, 19, -6, 14, -13, 6, -8, 0, -13, -6, -8, -14, -13, -19, -6, -11, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c("#3b0a24");
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe14a";
      ctx.beginPath();
      ctx.arc(0, 1.5, 2.6 + Math.sin(t * 8 + e.seed) * 0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "swooper": {
      ctx.rotate(-e.vx * 0.0022);
      additive(ctx, () => drawGlow(ctx, "#ff9f1c", 0, 0, 30, 0.3));
      ctx.fillStyle = c("#ff9f1c");
      ctx.strokeStyle = "#ffd9a0";
      ctx.lineWidth = 1.5;
      poly(ctx, [0, 17, 18, -8, 10, -13, 0, -6, -10, -13, -18, -8]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c("#7a3d00");
      poly(ctx, [0, 9, 6, -4, 0, -1, -6, -4]);
      ctx.fill();
      ctx.fillStyle = "#ffe14a";
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * 8, -11, 2 + Math.sin(t * 20 + s) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "shooter": {
      additive(ctx, () => drawGlow(ctx, "#8b5cf6", 0, 0, 40, 0.4));
      ctx.fillStyle = c("#5b21b6");
      ctx.fillRect(-23, 0, 6, 16);
      ctx.fillRect(17, 0, 6, 16);
      ctx.fillStyle = c("#7c3aed");
      ctx.strokeStyle = "#c4b5fd";
      ctx.lineWidth = 2;
      regular(ctx, 6, 20, Math.PI / 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c("#2e1065");
      regular(ctx, 6, 12, Math.PI / 6);
      ctx.fill();
      const charging = e.fireCd < 0.45 && e.state === 1;
      additive(ctx, () => drawGlow(ctx, "#ff2d55", 0, 2, charging ? 22 : 13, charging ? 1 : 0.7));
      ctx.fillStyle = "#ff2d55";
      ctx.beginPath();
      ctx.arc(0, 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(0, 3, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "tank": {
      additive(ctx, () => drawGlow(ctx, "#22c55e", 0, 0, 56, 0.35));
      ctx.fillStyle = c("#16a34a");
      ctx.strokeStyle = "#86efac";
      ctx.lineWidth = 2.5;
      regular(ctx, 8, 29, Math.PI / 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c("#14532d");
      regular(ctx, 8, 21, Math.PI / 8);
      ctx.fill();
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate(e.angle + (k * Math.PI) / 2);
        ctx.fillStyle = c("#bbf7d0");
        ctx.fillRect(-3.5, 14, 7, 14);
        ctx.restore();
      }
      additive(ctx, () => drawGlow(ctx, "#facc15", 0, 0, 20, 0.9));
      ctx.fillStyle = c("#facc15");
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "boss": {
      const frac = e.hp / e.maxHp;
      const col = frac > 0.66 ? "#38e1ff" : frac > 0.33 ? "#ffd23f" : "#ff3d5a";
      additive(ctx, () => drawGlow(ctx, col, 0, 6, 140, 0.28 + Math.sin(t * 5) * 0.05));

      // wings
      ctx.fillStyle = c("#2b1b4d");
      ctx.strokeStyle = "#8b5cf6";
      ctx.lineWidth = 2.5;
      poly(ctx, [-102, -14, -62, -36, -30, -20, 30, -20, 62, -36, 102, -14, 86, 22, 52, 14, 30, 42, 0, 62, -30, 42, -52, 14, -86, 22]);
      ctx.fill();
      ctx.stroke();

      // armour plates
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.scale(s, 1);
        ctx.fillStyle = c("#4c1d95");
        poly(ctx, [62, -22, 30, -14, 30, 20, 52, 10]);
        ctx.fill();
        // cannon pod
        ctx.fillStyle = c("#1e1b4b");
        ctx.strokeStyle = "#a78bfa";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(76, 4, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        additive(ctx, () => drawGlow(ctx, col, s * 76, 4, 14, 0.8));
      }

      // hull
      ctx.fillStyle = c("#5b2a9e");
      ctx.strokeStyle = "#c4b5fd";
      ctx.lineWidth = 2;
      poly(ctx, [-30, -26, 30, -26, 38, 10, 18, 46, 0, 56, -18, 46, -38, 10]);
      ctx.fill();
      ctx.stroke();

      // rotating ring
      for (let k = 0; k < 6; k++) {
        const a = e.angle * 0.8 + (k / 6) * Math.PI * 2;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 26, 6 + Math.sin(a) * 26, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // core
      ctx.fillStyle = "#0b0620";
      ctx.beginPath();
      ctx.arc(0, 6, 16, 0, Math.PI * 2);
      ctx.fill();
      additive(ctx, () => drawGlow(ctx, col, 0, 6, 30 + Math.sin(t * 8) * 3, 1));
      ctx.fillStyle = fl ? "#fff" : col;
      ctx.beginPath();
      ctx.arc(0, 6, 9 + Math.sin(t * 8) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.beginPath();
      ctx.arc(-2.5, 3, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// ---------- power-ups ----------
export const POWER_COLORS: Record<PowerType, string> = {
  weapon: "#ffd23f",
  shield: "#3fa7ff",
  bomb: "#ff7a3f",
  life: "#ff4f8b",
};

const POWER_LABEL: Record<PowerType, string> = {
  weapon: "W",
  shield: "S",
  bomb: "B",
  life: "+",
};

export function drawPowerUp(ctx: CanvasRenderingContext2D, p: PowerUp, t: number) {
  const col = POWER_COLORS[p.type];
  const bob = Math.sin(p.age * 4) * 2;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  additive(ctx, () => drawGlow(ctx, col, 0, 0, 34, 0.55 + Math.sin(t * 6) * 0.15));
  ctx.fillStyle = "#0b1226";
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.setLineDash([4, 7]);
  ctx.lineDashOffset = -p.age * 30;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = col;
  ctx.font = "900 15px Orbitron, ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(POWER_LABEL[p.type], 0, 1);
  ctx.restore();
}

// ---------- bullets ----------
export function drawMissile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  t: number,
) {
  const a = Math.atan2(vy, vx) + Math.PI / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  additive(ctx, () => {
    drawGlow(ctx, "#ffb340", 0, 8, 14 + Math.sin(t * 50) * 2, 0.9);
    drawGlow(ctx, "#ffb340", 0, 0, 12, 0.5);
  });
  ctx.fillStyle = "#fff0d0";
  poly(ctx, [0, -9, 3.5, -2, 3.5, 7, -3.5, 7, -3.5, -2]);
  ctx.fill();
  ctx.fillStyle = "#ff7a3f";
  poly(ctx, [0, -9, 3, -3, -3, -3]);
  ctx.fill();
  ctx.restore();
}

// ---------- HUD helpers ----------
export function drawMiniShip(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  poly(ctx, [0, -10, 3, -2, 11, 6, 9, 9, 3, 5, 0, 8, -3, 5, -9, 9, -11, 6, -3, -2]);
  ctx.fill();
  ctx.restore();
}
