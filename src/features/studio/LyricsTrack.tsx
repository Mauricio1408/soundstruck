import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import type { Verdict } from "../../audio/scoring";
import { easeOut } from "../../design/motion";
import { useStudioSession } from "./useStudioSession";

function pastWordClass(verdict: Verdict | undefined): string {
  switch (verdict) {
    case "hit":
      return "text-[var(--ss-hit)]";
    case "close":
      return "text-[var(--ss-close)]";
    case "miss":
      return "text-[var(--ss-miss)]";
    default:
      return "text-[var(--ss-text-faint)]";
  }
}

export function LyricsTrack() {
  const {
    state,
    song,
    activeNoteIndex,
    activeNoteName,
    wordVerdicts,
    liveFeedbackRef,
  } = useStudioSession();

  const shouldReduceMotion = useReducedMotion();
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const singing = state.phase === "singing";

  const tokens = useMemo(
    () =>
      song.melody.map((n, index) => ({
        index,
        text: n.lyric?.trim() || n.note,
        note: n.note,
      })),
    [song.melody],
  );

  // Sync live verdict onto the active word via data attribute in rAF (no React re-render)
  useEffect(() => {
    if (!singing) {
      if (activeWordRef.current) activeWordRef.current.dataset.verdict = "silent";
      return;
    }
    let raf = 0;
    const sync = () => {
      const el = activeWordRef.current;
      if (el) {
        const v = liveFeedbackRef.current.verdict;
        if (el.dataset.verdict !== v) {
          el.dataset.verdict = v;
        }
      }
      raf = requestAnimationFrame(sync);
    };
    raf = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(raf);
  }, [singing, activeNoteIndex, liveFeedbackRef]);

  const pastTokens = tokens.slice(Math.max(0, activeNoteIndex - 2), activeNoteIndex);
  const currentToken = tokens[activeNoteIndex] ?? tokens[0];
  const upcomingTokens = tokens.slice(activeNoteIndex + 1, activeNoteIndex + 4);

  return (
    <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center select-none">
      <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ss-border)] bg-[var(--ss-bg-raised)]/80 px-3 py-1 backdrop-blur-xs">
        <span className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
          Target
        </span>
        <span className="ss-mono text-[length:var(--ss-text-xs)] font-semibold text-[var(--ss-target)]">
          ♪ {activeNoteName}
        </span>
      </div>

      <div className="flex min-h-[3.5rem] flex-wrap items-baseline justify-center gap-x-3.5 gap-y-1">
        {/* Already sung words, colored by their scored verdict */}
        {singing &&
          pastTokens.map((t) => (
            <span
              key={t.index}
              className={`text-[length:var(--ss-text-lg)] font-medium transition-colors duration-[var(--ss-dur-base)] ${pastWordClass(wordVerdicts[t.index])}`}
            >
              {t.text}
            </span>
          ))}

        {/* Current active word (big) */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={`${song.id}-${currentToken.index}`}
            ref={activeWordRef}
            data-verdict="silent"
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 10, scale: 0.94 }
            }
            animate={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -8, scale: 0.95 }
            }
            transition={shouldReduceMotion ? { duration: 0.1 } : easeOut}
            className="ss-display inline-block text-[length:var(--ss-text-2xl)] font-bold text-[var(--ss-text)] transition-colors duration-[var(--ss-dur-fast)] data-[verdict=hit]:text-[var(--ss-hit)] data-[verdict=close]:text-[var(--ss-close)] data-[verdict=miss]:text-[var(--ss-miss)]"
          >
            {currentToken.text}
          </motion.span>
        </AnimatePresence>

        {/* Next 3 dimmed words */}
        {upcomingTokens.map((t) => (
          <span
            key={t.index}
            className="text-[length:var(--ss-text-lg)] font-medium text-[var(--ss-text-faint)]"
          >
            {t.text}
          </span>
        ))}
      </div>

      {!singing && state.phase !== "countdown" && (
        <p className="pointer-coarse:hidden text-[length:var(--ss-text-xs)] text-[var(--ss-text-faint)]">
          Press <kbd className="ss-mono rounded bg-[var(--ss-surface-active)] px-1.5 py-0.5 text-[var(--ss-text-muted)]">Space</kbd> or Play to begin
        </p>
      )}
    </div>
  );
}
