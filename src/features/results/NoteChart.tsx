import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { MelodyNote } from "../../content/songs";
import { scoreBandColor } from "./ScoreRing";

export interface NoteChartProps {
  notes: MelodyNote[];
  noteAccuracy: number[];
}

export function NoteChart({ notes, noteAccuracy }: NoteChartProps) {
  const reduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (notes.length === 0) {
    return (
      <p className="text-[length:var(--ss-text-sm)] text-[var(--ss-text-muted)]">
        No note breakdown available for this session.
      </p>
    );
  }

  const slotW = 36;
  const barW = 22;
  const padX = 12;
  const topPad = 14;
  const maxBarH = 104;
  const baselineY = topPad + maxBarH;
  const svgHeight = baselineY + 30;
  const svgWidth = Math.max(320, notes.length * slotW + padX * 2);
  const needsScroll = notes.length > 16;

  const activeNote = activeIndex !== null ? notes[activeIndex] : null;
  const activeAcc =
    activeIndex !== null
      ? Math.max(0, Math.min(1, noteAccuracy[activeIndex] ?? 0))
      : 0;
  const activePct = Math.round(activeAcc * 100);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 min-h-[28px]">
        <h2 className="text-[length:var(--ss-text-sm)] font-semibold text-[var(--ss-text)]">
          Note-by-note accuracy
        </h2>

        {activeNote ? (
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--ss-border-strong)] bg-[var(--ss-surface-active)] px-3 py-1 text-[length:var(--ss-text-xs)]"
          >
            <span className="ss-mono font-semibold text-[var(--ss-text)]">
              {activeNote.note}
            </span>
            {activeNote.lyric?.trim() && (
              <span className="text-[var(--ss-text-muted)]">
                “{activeNote.lyric.trim()}”
              </span>
            )}
            <span
              className="ss-mono font-semibold"
              style={{ color: scoreBandColor(activePct) }}
            >
              {activePct}%
            </span>
          </div>
        ) : (
          <span className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-faint)]">
            Hover or focus a bar for details
          </span>
        )}
      </div>

      <div className={needsScroll ? "overflow-x-auto pb-2" : ""}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className={needsScroll ? "h-40 w-full min-w-[640px]" : "h-40 w-full"}
          role="list"
          aria-label="Note accuracy chart"
        >
          {/* Baseline */}
          <line
            x1={padX}
            y1={baselineY}
            x2={svgWidth - padX}
            y2={baselineY}
            stroke="var(--ss-border)"
            strokeWidth={1}
          />

          {notes.map((note, i) => {
            const acc = Math.max(0, Math.min(1, noteAccuracy[i] ?? 0));
            const pct = Math.round(acc * 100);
            const barH = Math.max(6, Math.round(acc * maxBarH));
            const x = padX + i * slotW + (slotW - barW) / 2;
            const y = baselineY - barH;
            const cx = x + barW / 2;
            const color = scoreBandColor(pct);
            const lyric = note.lyric?.trim() ?? "";
            const label = lyric
              ? `Note ${note.note}, lyric '${lyric}', ${pct}% accurate`
              : `Note ${note.note}, ${pct}% accurate`;
            const isActive = activeIndex === i;

            return (
              <g
                key={`${i}-${note.note}`}
                role="img"
                tabIndex={0}
                aria-label={label}
                onMouseEnter={() => setActiveIndex(i)}
                onMouseLeave={() =>
                  setActiveIndex((prev) => (prev === i ? null : prev))
                }
                onFocus={() => setActiveIndex(i)}
                onBlur={() =>
                  setActiveIndex((prev) => (prev === i ? null : prev))
                }
                className="cursor-pointer outline-none"
              >
                {/* Invisible hit target for easier pointer & focus interaction */}
                <rect
                  x={x - 6}
                  y={topPad - 4}
                  width={barW + 12}
                  height={maxBarH + 28}
                  rx={8}
                  fill={isActive ? "var(--ss-surface-hover)" : "transparent"}
                  stroke={isActive ? "var(--ss-target)" : "transparent"}
                  strokeWidth={1.5}
                />

                <motion.rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={6}
                  fill={color}
                  initial={
                    reduceMotion ? { opacity: 1 } : { opacity: 0, scaleY: 0.15 }
                  }
                  animate={{ opacity: 1, scaleY: 1 }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.32,
                    ease: [0.22, 1, 0.36, 1],
                    delay: reduceMotion ? 0 : Math.min(i * 0.025, 0.45),
                  }}
                  style={{ transformOrigin: `${cx}px ${baselineY}px` }}
                />

                <text
                  x={cx}
                  y={baselineY + 18}
                  textAnchor="middle"
                  fill={isActive ? "var(--ss-text)" : "var(--ss-text-muted)"}
                  fontSize={11}
                  fontFamily="var(--ss-font-ui)"
                >
                  {lyric || note.note}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
