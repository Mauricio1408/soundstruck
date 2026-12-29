import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import type { LiveFeedback } from "./useStudioSession";

export interface CentsNeedleProps {
  liveRef: { current: LiveFeedback };
  active: boolean;
}

const MAX_TRAVEL_PX = 26;

export function CentsNeedle({ liveRef, active }: CentsNeedleProps) {
  const shouldReduceMotion = useReducedMotion();
  const yTarget = useMotionValue(0);
  const ySpring = useSpring(yTarget, { stiffness: 320, damping: 28, mass: 0.5 });

  const dotRef = useRef<HTMLDivElement | null>(null);
  const readoutRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!active) {
      yTarget.set(0);
      if (dotRef.current) dotRef.current.dataset.verdict = "silent";
      if (readoutRef.current) readoutRef.current.textContent = "—";
      return;
    }

    let raf = 0;
    const tick = () => {
      const { verdict, cents } = liveRef.current;
      if (cents === null || verdict === "silent") {
        yTarget.set(0);
        if (dotRef.current && dotRef.current.dataset.verdict !== "silent") {
          dotRef.current.dataset.verdict = "silent";
        }
        if (readoutRef.current && readoutRef.current.textContent !== "—") {
          readoutRef.current.textContent = "—";
        }
      } else {
        const clamped = Math.max(-100, Math.min(100, cents));
        // Positive cents (sharp) moves upward (-y); negative cents (flat) moves downward (+y)
        yTarget.set((-clamped / 100) * MAX_TRAVEL_PX);
        if (dotRef.current && dotRef.current.dataset.verdict !== verdict) {
          dotRef.current.dataset.verdict = verdict;
        }
        if (readoutRef.current) {
          const rounded = Math.round(cents);
          const formatted = rounded > 0 ? `+${rounded}¢` : `${rounded}¢`;
          if (readoutRef.current.textContent !== formatted) {
            readoutRef.current.textContent = formatted;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, liveRef, yTarget]);

  return (
    <div
      className="flex h-full w-20 shrink-0 flex-col items-center justify-between rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2 py-2 select-none"
      aria-label="Pitch cents tuner"
    >
      <span className="text-[10px] font-medium tracking-wide text-[var(--ss-text-faint)]">
        ♯ sharp
      </span>

      <div className="relative flex w-full flex-1 items-center justify-center my-1">
        {/* Vertical rail */}
        <div className="h-full w-px bg-[var(--ss-border-strong)]" />
        {/* Center 0-cents tick */}
        <div className="absolute inset-x-3 h-px bg-[color-mix(in_srgb,var(--ss-hit)_45%,transparent)]" />
        {/* Moving needle pill */}
        <motion.div
          ref={dotRef}
          data-verdict="silent"
          style={{ y: shouldReduceMotion ? yTarget : ySpring }}
          className="absolute h-2.5 w-8 rounded-full bg-[var(--ss-coach)] shadow-sm transition-colors duration-[var(--ss-dur-fast)] data-[verdict=hit]:bg-[var(--ss-hit)] data-[verdict=close]:bg-[var(--ss-close)] data-[verdict=miss]:bg-[var(--ss-miss)] data-[verdict=silent]:bg-[var(--ss-border-strong)]"
        />
      </div>

      <div className="flex flex-col items-center leading-tight">
        <span
          ref={readoutRef}
          className="ss-mono text-[11px] text-[var(--ss-text-muted)]"
        >
          —
        </span>
        <span className="text-[10px] font-medium tracking-wide text-[var(--ss-text-faint)]">
          ♭ flat
        </span>
      </div>
    </div>
  );
}
