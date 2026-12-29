import { useCallback, useEffect, useRef, useState } from "react";
import { BombButton, TopButtons } from "./components/HudControls";
import {
  GameOverScreen,
  KeyCap,
  MenuScreen,
  POWER_INFO,
  PauseScreen,
  PowerBadge,
} from "./components/Screens";
import { Engine } from "./game/engine";
import type { GameResult, GameState } from "./game/types";

function SidePanel({ side }: { side: "left" | "right" }) {
  return (
    <aside className="font-display pointer-events-none hidden w-64 shrink-0 flex-col gap-5 px-4 text-slate-300 xl:flex">
      {side === "left" ? (
        <>
          <div>
            <div className="text-[10px] tracking-[0.35em] text-cyan-300/70 uppercase">Flight manual</div>
            <div className="mt-1 h-px bg-gradient-to-r from-cyan-300/40 to-transparent" />
          </div>
          <ul className="flex flex-col gap-3 text-[11px] tracking-wider">
            <li className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Move</span>
              <span className="flex gap-1">
                <KeyCap>W</KeyCap>
                <KeyCap>A</KeyCap>
                <KeyCap>S</KeyCap>
                <KeyCap>D</KeyCap>
              </span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Or</span>
              <span className="flex gap-1">
                <KeyCap>←</KeyCap>
                <KeyCap>↑</KeyCap>
                <KeyCap>↓</KeyCap>
                <KeyCap>→</KeyCap>
              </span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Mouse</span>
              <span className="text-slate-200">Ship follows</span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Bomb</span>
              <KeyCap>Space</KeyCap>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Pause</span>
              <KeyCap>P</KeyCap>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Mute</span>
              <KeyCap>M</KeyCap>
            </li>
          </ul>
          <p className="text-[10px] leading-relaxed tracking-wide text-slate-500 normal-case">
            Your ship fires automatically. Chain kills to build a score multiplier — getting hit
            resets it and costs a weapon level.
          </p>
        </>
      ) : (
        <>
          <div>
            <div className="text-[10px] tracking-[0.35em] text-amber-300/70 uppercase">Power-ups</div>
            <div className="mt-1 h-px bg-gradient-to-r from-amber-300/40 to-transparent" />
          </div>
          <ul className="flex flex-col gap-4">
            {POWER_INFO.map((p) => (
              <li key={p.key} className="flex items-center gap-3">
                <PowerBadge k={p.key} color={p.color} size={32} />
                <div>
                  <div className="text-[11px] font-bold tracking-wider text-slate-200 uppercase">{p.label}</div>
                  <div className="text-[10px] tracking-wide text-slate-500 normal-case">{p.desc}</div>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-[10px] leading-relaxed tracking-wide text-slate-500 normal-case">
            Every 5th wave a boss arrives. Beat it for bonus loot.
          </p>
        </>
      )}
    </aside>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);

  const [screen, setScreen] = useState<GameState>("menu");
  const [result, setResult] = useState<GameResult | null>(null);
  const [hud, setHud] = useState({ bombs: 2, lives: 3 });
  const [muted, setMuted] = useState(false);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine(canvas, {
      onState: (s) => {
        setScreen(s);
        setBest(engine.getBest());
      },
      onOver: (r) => setResult(r),
      onHud: (h) => setHud(h),
      onMute: (m) => setMuted(m),
    });
    engineRef.current = engine;
    setBest(engine.getBest());
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const start = useCallback(() => engineRef.current?.start(), []);
  const pause = useCallback(() => engineRef.current?.pause(), []);
  const resume = useCallback(() => engineRef.current?.resume(), []);
  const quit = useCallback(() => engineRef.current?.toMenu(), []);
  const bomb = useCallback(() => engineRef.current?.bomb(), []);
  const mute = useCallback(() => engineRef.current?.toggleMute(), []);

  const playing = screen === "playing";

  return (
    <div className="relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-[#03050f]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(76,50,180,0.22),transparent_60%),radial-gradient(ellipse_at_50%_100%,rgba(20,140,200,0.12),transparent_55%)]" />

      <SidePanel side="left" />

      <main
        className="relative z-10 overflow-hidden bg-[#04051a] shadow-[0_0_90px_rgba(56,225,255,0.14)] sm:rounded-2xl sm:ring-1 sm:ring-cyan-300/20"
        style={{ height: "min(100dvh, 150vw)", aspectRatio: "2 / 3" }}
      >
        <canvas ref={canvasRef} className="h-full w-full" aria-label="Starfall game canvas" />

        <TopButtons muted={muted} playing={playing} onMute={mute} onPause={pause} />
        {playing && <BombButton count={hud.bombs} onBomb={bomb} />}

        {screen === "menu" && <MenuScreen best={best} onStart={start} />}
        {screen === "paused" && <PauseScreen onResume={resume} onRestart={start} onQuit={quit} />}
        {screen === "over" && result && <GameOverScreen result={result} onRetry={start} onQuit={quit} />}
      </main>

      <SidePanel side="right" />
    </div>
  );
}
