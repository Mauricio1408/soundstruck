import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";

export interface ScoreRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
}

export function scoreBandColor(score: number): string {
  if (score >= 85) return "var(--ss-hit)";
  if (score >= 60) return "var(--ss-close)";
  return "var(--ss-miss)";
}

export function scoreHeadline(score: number): string {
  if (score >= 85) return "Struck gold.";
  if (score >= 60) return "Getting warmer.";
  return "Every pro started here.";
}

export function ScoreRing({ score, size = 192, strokeWidth = 12 }: ScoreRingProps) {
  const reduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const bandColor = scoreBandColor(clamped);

  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - clamped / 100);

  const count = useMotionValue(reduceMotion ? clamped : 0);
  const rounded = useTransform(count, (v) => Math.round(v));

  useEffect(() => {
    if (reduceMotion) {
      count.set(clamped);
      return;
    }
    count.set(0);
    const controls = animate(count, clamped, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
    });
    return () => controls.stop();
  }, [clamped, count, reduceMotion]);

  return (
    <div
      role="img"
      aria-label={`Score ${clamped} out of 100`}
      className="relative inline-flex items-center justify-center"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="h-44 w-44 sm:h-48 sm:w-48 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--ss-border-strong)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={bandColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: reduceMotion ? targetOffset : circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: 0.9, ease: [0.22, 1, 0.36, 1] }
          }
        />
      </svg>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
      >
        <motion.span
          className="ss-display text-[length:var(--ss-text-hero)] font-bold leading-none tabular-nums"
          style={{ color: bandColor }}
        >
          {rounded}
        </motion.span>
        <span className="ss-mono mt-1 text-[length:var(--ss-text-xs)] text-[var(--ss-text-faint)]">
          / 100
        </span>
      </div>
    </div>
  );
}
