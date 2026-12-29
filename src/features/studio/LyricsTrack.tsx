import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import type { Verdict } from "../../audio/scoring";
import { lyricLineAtTime } from "../../content/songs";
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
    lyricOffsetSec,
    nudgeLyricOffset,
  } = useStudioSession();

  const shouldReduceMotion = useReducedMotion();
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const singing = state.phase === "singing";
  const hasSyncedLyrics = Boolean(song.lyrics && song.lyrics.length > 0);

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

  const synced = useMemo(
    () => (hasSyncedLyrics ? lyricLineAtTime(song, state.elapsed, lyricOffsetSec) : null),
    [hasSyncedLyrics, song, state.elapsed, lyricOffsetSec],
  );

  const pastTokens = tokens.slice(Math.max(0, activeNoteIndex - 2), activeNoteIndex);
  const currentToken = tokens[activeNoteIndex] ?? tokens[0];
  const upcomingTokens = tokens.slice(activeNoteIndex + 1, activeNoteIndex + 4);

  return (
    <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center select-none">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ss-border)] bg-[var(--ss-bg-raised)]/80 px-3 py-1 backdrop-blur-xs">
          <span className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
            Target
          </span>
          <span className="ss-mono text-[length:var(--ss-text-xs)] font-semibold text-[var(--ss-target)]">
            ♪ {activeNoteName}
          </span>
        </div>

        {hasSyncedLyrics && (
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--ss-border)] bg-[var(--ss-bg-raised)]/80 px-2 py-0.5 text-[11px] text-[var(--ss-text-muted)]">
            <button
              type="button"
              onClick={() => nudgeLyricOffset(-0.05)}
              aria-label="Shift lyrics 50ms earlier"
              className="px-1.5 py-0.5 hover:text-[var(--ss-text)] cursor-pointer"
            >
              −50ms
            </button>
            <span className="ss-mono text-[10px] text-[var(--ss-text-faint)]">
              {lyricOffsetSec >= 0 ? `+${Math.round(lyricOffsetSec * 1000)}` : Math.round(lyricOffsetSec * 1000)}ms
            </span>
            <button
              type="button"
              onClick={() => nudgeLyricOffset(0.05)}
              aria-label="Shift lyrics 50ms later"
              className="px-1.5 py-0.5 hover:text-[var(--ss-text)] cursor-pointer"
            >
              +50ms
            </button>
          </div>
        )}
      </div>

      {hasSyncedLyrics && synced ? (
        <div className="flex min-h-[4rem] max-w-2xl flex-col items-center justify-center gap-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={`${song.id}-line-${synced.index}`}
              ref={activeWordRef}
              data-verdict="silent"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={shouldReduceMotion ? { duration: 0.1 } : easeOut}
              className="ss-display text-[length:var(--ss-text-xl)] font-bold leading-snug text-[var(--ss-text)] transition-colors duration-[var(--ss-dur-fast)] data-[verdict=hit]:text-[var(--ss-hit)] data-[verdict=close]:text-[var(--ss-close)] data-[verdict=miss]:text-[var(--ss-miss)]"
            >
              {synced.current?.words && synced.current.words.length > 0 ? (
                synced.current.words.map((w, idx) => {
                  const adj = state.elapsed + (song.lyricOffsetSec ?? 0) + lyricOffsetSec;
                  const active = adj >= w.startSec && adj < w.endSec;
                  return (
                    <span
                      key={idx}
                      className={active ? "text-[var(--ss-target)]" : undefined}
                    >
                      {w.text}{" "}
                    </span>
                  );
                })
              ) : (
                synced.current?.text ?? "♪ Instrumental ♪"
              )}
            </motion.span>
          </AnimatePresence>

          {synced.next && (
            <span className="max-w-xl truncate text-[length:var(--ss-text-sm)] font-medium text-[var(--ss-text-faint)]">
              {synced.next.text}
            </span>
          )}
        </div>
      ) : currentToken ? (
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
      ) : (
        <div className="flex min-h-[3.5rem] items-center justify-center text-[length:var(--ss-text-sm)] text-[var(--ss-text-faint)]">
          Follow the piano roll notes below
        </div>
      )}

      {!singing && state.phase !== "countdown" && (
        <p className="pointer-coarse:hidden text-[length:var(--ss-text-xs)] text-[var(--ss-text-faint)]">
          Press <kbd className="ss-mono rounded bg-[var(--ss-surface-active)] px-1.5 py-0.5 text-[var(--ss-text-muted)]">Space</kbd> or Play to begin
        </p>
      )}
    </div>
  );
}
