import { Circle, Pause, Play, SkipBack, SkipForward, Square } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useApp } from "../../state/AppProvider";
import { useStudioSession } from "./useStudioSession";

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Transport() {
  const { media } = useApp();
  const {
    state,
    countValue,
    recSeconds,
    stepSong,
    togglePlay,
    toggleRecord,
  } = useStudioSession();
  const shouldReduceMotion = useReducedMotion();

  const isActive = state.phase === "singing" || state.phase === "countdown";

  return (
    <div
      className="flex items-center justify-center gap-3 sm:gap-5 pt-1"
      role="group"
      aria-label="Playback and recording transport"
    >
      <button
        type="button"
        onClick={() => stepSong(-1)}
        aria-label="Previous song"
        className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] active:scale-[0.97] transition-[transform,background-color,color] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] cursor-pointer"
      >
        <SkipBack className="h-5 w-5" />
      </button>

      {/* Primary 64px Play/Pause button */}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isActive ? "Pause" : "Play"}
        className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--ss-coach)] text-[var(--ss-text)] shadow-[0_0_28px_color-mix(in_srgb,var(--ss-coach)_45%,transparent)] hover:brightness-110 active:scale-[0.96] transition-[transform,filter] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] cursor-pointer"
      >
        {state.phase === "countdown" && countValue !== null ? (
          <span className="ss-display text-[length:var(--ss-text-lg)] font-bold">
            {countValue}
          </span>
        ) : isActive ? (
          <Pause className="h-7 w-7 fill-current" />
        ) : (
          <Play className="h-7 w-7 translate-x-0.5 fill-current" />
        )}
      </button>

      <button
        type="button"
        onClick={() => stepSong(1)}
        aria-label="Next song"
        className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] active:scale-[0.97] transition-[transform,background-color,color] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] cursor-pointer"
      >
        <SkipForward className="h-5 w-5" />
      </button>

      {/* Record button: turns --ss-live with pulsing dot and ss-mono timer */}
      <button
        type="button"
        onClick={toggleRecord}
        aria-label={media.recording ? "Stop recording" : "Start recording"}
        aria-pressed={media.recording}
        className={`inline-flex min-h-[var(--ss-tap)] items-center gap-2 rounded-[var(--ss-radius-md)] px-3.5 py-2 text-[length:var(--ss-text-xs)] font-semibold active:scale-[0.97] transition-[transform,background-color,border-color,color] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] cursor-pointer ${
          media.recording
            ? "border border-transparent bg-[var(--ss-live)] text-[var(--ss-text)]"
            : "border border-[var(--ss-border)] bg-[var(--ss-surface)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)]"
        }`}
      >
        {media.recording ? (
          <>
            <span
              className={`h-2.5 w-2.5 rounded-full bg-[var(--ss-text)] ${
                shouldReduceMotion ? "" : "animate-pulse"
              }`.trim()}
            />
            <span className="ss-mono">{formatClock(recSeconds)}</span>
            <Square className="h-3.5 w-3.5 fill-current" />
          </>
        ) : (
          <>
            <Circle className="h-3.5 w-3.5 fill-[var(--ss-live)] text-[var(--ss-live)]" />
            <span className="hidden sm:inline">Record</span>
          </>
        )}
      </button>
    </div>
  );
}
