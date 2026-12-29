import { cn } from "../utils/cn";

const iconBtn =
  "pointer-events-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-[#0a1030]/70 text-slate-200 backdrop-blur transition hover:border-cyan-300/60 hover:text-white active:scale-90 outline-none focus-visible:ring-2 focus-visible:ring-cyan-300";

export function TopButtons({
  muted,
  playing,
  onMute,
  onPause,
}: {
  muted: boolean;
  playing: boolean;
  onMute: () => void;
  onPause: () => void;
}) {
  return (
    <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex gap-2">
      <button
        type="button"
        aria-label={muted ? "Unmute" : "Mute"}
        title="Mute (M)"
        className={iconBtn}
        onClick={(e) => {
          e.currentTarget.blur();
          onMute();
        }}
      >
        {muted ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5 6 9H2v6h4l5 4V5Z" />
            <path d="m22 9-6 6" />
            <path d="m16 9 6 6" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5 6 9H2v6h4l5 4V5Z" />
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.5 5.5a9 9 0 0 1 0 13" />
          </svg>
        )}
      </button>
      {playing && (
        <button
          type="button"
          aria-label="Pause"
          title="Pause (P)"
          className={iconBtn}
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        </button>
      )}
    </div>
  );
}

export function BombButton({ count, onBomb }: { count: number; onBomb: () => void }) {
  const empty = count <= 0;
  return (
    <button
      type="button"
      aria-label="Bomb"
      title="Bomb (Space)"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onBomb();
      }}
      onKeyDown={(e) => e.preventDefault()}
      tabIndex={-1}
      className={cn(
        "absolute right-3 bottom-3 z-10 flex h-[68px] w-[68px] cursor-pointer touch-none flex-col items-center justify-center rounded-full border-2 outline-none transition active:scale-90",
        empty
          ? "border-white/10 bg-[#0a1030]/50 text-slate-600"
          : "border-orange-400/70 bg-orange-500/15 text-orange-200 shadow-[0_0_24px_rgba(255,122,63,0.35)] hover:bg-orange-500/25",
      )}
    >
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="14" r="7" fill="currentColor" fillOpacity={0.2} />
        <path d="M15.5 9.5 18 7" />
        <path d="M18 7h2.5" />
        <path d="M20 3.5v1.5" />
        <path d="M22 5.5h-1.5" />
        <path d="M17.5 4.5 16.5 5.5" />
      </svg>
      <span className="font-display -mt-0.5 text-[11px] leading-none font-black">×{count}</span>
    </button>
  );
}
