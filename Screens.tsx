import { useEffect, useState, type ReactNode } from "react";
import type { GameResult } from "../game/types";
import { cn } from "../utils/cn";

// ---------------------------------------------------------------- shared ui
type BtnProps = {
  children: ReactNode;
  onClick: () => void;
  variant?: "primary" | "ghost";
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
};

export function Btn({ children, onClick, variant = "ghost", autoFocus, disabled, className }: BtnProps) {
  return (
    <button
      type="button"
      autoFocus={autoFocus}
      disabled={disabled}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className={cn(
        "font-display w-full cursor-pointer rounded-xl px-6 py-3 text-sm font-bold tracking-[0.2em] uppercase transition duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-cyan-300 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
        variant === "primary"
          ? "bg-gradient-to-r from-cyan-400 to-violet-500 text-[#03050f] shadow-[0_0_28px_rgba(56,225,255,0.45)] hover:brightness-110 hover:shadow-[0_0_40px_rgba(56,225,255,0.65)]"
          : "border border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300/50 hover:bg-white/10 hover:text-white",
        className,
      )}
    >
      {children}
    </button>
  );
}

export const POWER_INFO = [
  { key: "W", label: "Weapon upgrade", color: "#ffd23f", desc: "Stronger spread, up to 5 levels" },
  { key: "S", label: "Shield", color: "#3fa7ff", desc: "Temporary invulnerable bubble" },
  { key: "B", label: "Bomb", color: "#ff7a3f", desc: "Wipes bullets, hurts everything" },
  { key: "+", label: "Extra life", color: "#ff4f8b", desc: "Up to 5 lives" },
] as const;

export function PowerBadge({ k, color, size = 28 }: { k: string; color: string; size?: number }) {
  return (
    <span
      className="font-display inline-flex shrink-0 items-center justify-center rounded-full border-2 bg-[#0b1226] font-black"
      style={{
        width: size,
        height: size,
        borderColor: color,
        color,
        fontSize: size * 0.5,
        boxShadow: `0 0 14px ${color}66`,
      }}
    >
      {k}
    </span>
  );
}

export function KeyCap({ children }: { children: ReactNode }) {
  return (
    <kbd className="font-display inline-flex min-w-7 items-center justify-center rounded-md border border-white/20 border-b-2 bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-100">
      {children}
    </kbd>
  );
}

function ShipArt({ className }: { className?: string }) {
  return (
    <svg viewBox="-34 -36 68 84" className={className} aria-hidden>
      <defs>
        <radialGradient id="flameGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38e1ff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#38e1ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="0" cy="30" rx="16" ry="22" fill="url(#flameGlow)" />
      <path d="M-7 15 L7 15 L0 40 Z" fill="#38e1ff">
        <animate attributeName="d" dur="0.18s" repeatCount="indefinite" values="M-7 15 L7 15 L0 38 Z;M-7 15 L7 15 L0 44 Z;M-7 15 L7 15 L0 38 Z" />
      </path>
      <path d="M-3.5 15 L3.5 15 L0 30 Z" fill="#fff" />
      {[-1, 1].map((s) => (
        <g key={s} transform={`scale(${s} 1)`}>
          <path d="M0 -8 L10 -4 L28 14 L24 21 L10 14 L0 19 Z" fill="#1d4ed8" stroke="#7cc4ff" strokeWidth="1.5" />
          <path d="M13 2 L22 14 L18 15 L10 7 Z" fill="#38e1ff" />
          <circle cx="26" cy="16" r="1.8" fill={s === 1 ? "#4ade80" : "#ff4d6d"} />
        </g>
      ))}
      <path d="M0 -29 L5.5 -10 L6.5 10 L3.5 19 L-3.5 19 L-6.5 10 L-5.5 -10 Z" fill="#e6f1ff" stroke="#9fd8ff" />
      <ellipse cx="0" cy="-7" rx="3.2" ry="7" fill="#0ea5e9" />
    </svg>
  );
}

// ---------------------------------------------------------------- overlays
function Shell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "absolute inset-0 z-20 flex flex-col items-center justify-center overflow-y-auto bg-[#03050f]/60 px-6 py-6 backdrop-blur-[2px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function MenuScreen({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <Shell className="bg-gradient-to-b from-[#03050f]/70 via-[#03050f]/35 to-[#03050f]/80">
      <div className="pop-in flex w-full max-w-sm flex-col items-center gap-5">
        <ShipArt className="float h-24 w-20 drop-shadow-[0_0_18px_rgba(56,225,255,0.5)]" />
        <div className="text-center">
          <h1 className="title-glow font-display bg-gradient-to-b from-white via-cyan-200 to-violet-400 bg-clip-text text-5xl font-black tracking-[0.12em] text-transparent sm:text-6xl">
            STARFALL
          </h1>
          <p className="font-display mt-2 text-[10px] tracking-[0.45em] text-cyan-200/70 uppercase">
            Arcade Space Shooter
          </p>
        </div>

        <div className="mt-1 w-full max-w-[260px]">
          <Btn variant="primary" onClick={onStart} autoFocus className="pulse-soft py-4 text-base">
            Launch
          </Btn>
        </div>

        <div className="font-display text-center text-[11px] tracking-[0.25em] text-slate-400 uppercase">
          Best <span className="ml-1 text-sm font-bold text-amber-300">{best.toLocaleString()}</span>
        </div>

        <div className="mt-1 grid w-full grid-cols-2 gap-x-4 gap-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-[11px] text-slate-300">
          <div className="col-span-2 font-display text-[9px] tracking-[0.3em] text-slate-500 uppercase">
            Controls
          </div>
          <div className="flex items-center gap-2">
            <span className="flex gap-0.5">
              <KeyCap>WASD</KeyCap>
            </span>
            <span className="text-slate-400">Move</span>
          </div>
          <div className="flex items-center gap-2">
            <KeyCap>Mouse</KeyCap>
            <span className="text-slate-400">Follow</span>
          </div>
          <div className="flex items-center gap-2">
            <KeyCap>Space</KeyCap>
            <span className="text-slate-400">Bomb</span>
          </div>
          <div className="flex items-center gap-2">
            <KeyCap>P</KeyCap>
            <span className="text-slate-400">Pause</span>
          </div>
          <div className="col-span-2 text-slate-400">
            Touch: <span className="text-slate-200">drag anywhere</span> to fly · ship auto-fires
          </div>
        </div>

        <div className="grid w-full grid-cols-4 gap-2">
          {POWER_INFO.map((p) => (
            <div key={p.key} className="flex flex-col items-center gap-1.5 text-center">
              <PowerBadge k={p.key} color={p.color} size={30} />
              <span className="text-[9px] leading-tight text-slate-400">{p.label}</span>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

export function PauseScreen({
  onResume,
  onRestart,
  onQuit,
}: {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  return (
    <Shell className="bg-[#03050f]/70 backdrop-blur-sm">
      <div className="pop-in flex w-full max-w-[280px] flex-col items-center gap-3">
        <h2 className="font-display mb-3 text-3xl font-black tracking-[0.25em] text-white">PAUSED</h2>
        <Btn variant="primary" onClick={onResume} autoFocus>
          Resume
        </Btn>
        <Btn onClick={onRestart}>Restart</Btn>
        <Btn onClick={onQuit}>Main menu</Btn>
        <p className="font-display mt-3 text-[10px] tracking-[0.2em] text-slate-500 uppercase">
          <KeyCap>P</KeyCap> resume · <KeyCap>M</KeyCap> mute
        </p>
      </div>
    </Shell>
  );
}

export function GameOverScreen({
  result,
  onRetry,
  onQuit,
}: {
  result: GameResult;
  onRetry: () => void;
  onQuit: () => void;
}) {
  // short delay so frantic bomb-mashing can't skip the screen by accident
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setArmed(true), 700);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <Shell className="bg-[#050210]/75 backdrop-blur-sm">
      <div className="pop-in flex w-full max-w-xs flex-col items-center gap-4">
        <h2 className="font-display text-4xl font-black tracking-[0.15em] text-rose-400 drop-shadow-[0_0_18px_rgba(251,113,133,0.55)]">
          GAME OVER
        </h2>

        {result.isBest && (
          <div className="font-display pulse-soft rounded-full border border-amber-300/60 bg-amber-300/10 px-4 py-1 text-[10px] font-bold tracking-[0.3em] text-amber-300 uppercase">
            ★ New high score ★
          </div>
        )}

        <div className="w-full rounded-2xl border border-white/10 bg-white/[0.05] p-5 text-center">
          <div className="font-display text-[10px] tracking-[0.35em] text-slate-400 uppercase">Final score</div>
          <div className="font-display mt-1 text-4xl font-black text-white tabular-nums">
            {result.score.toLocaleString()}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
            <Stat label="Wave" value={String(result.wave)} />
            <Stat label="Kills" value={String(result.kills)} />
            <Stat label="Best" value={result.best.toLocaleString()} accent />
          </div>
        </div>

        <div className={cn("flex w-full flex-col gap-3 transition-opacity", armed ? "opacity-100" : "opacity-40")}>
          <Btn variant="primary" onClick={onRetry} disabled={!armed}>
            Play again
          </Btn>
          <Btn onClick={onQuit} disabled={!armed}>
            Main menu
          </Btn>
        </div>
      </div>
    </Shell>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <div className="font-display text-[9px] tracking-[0.25em] text-slate-500 uppercase">{label}</div>
      <div className={cn("font-display mt-0.5 text-lg font-bold tabular-nums", accent ? "text-amber-300" : "text-slate-100")}>
        {value}
      </div>
    </div>
  );
}
