import { useEffect, useRef } from "react";

export interface LevelMeterProps {
  frameRef: { current: { rms: number } };
  active?: boolean;
  className?: string;
}

export function LevelMeter({ frameRef, active = true, className = "" }: LevelMeterProps) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const el = barRef.current;
      if (el) {
        const rms = active ? (frameRef.current?.rms ?? 0) : 0;
        const level = Math.min(1, Math.max(0, rms * 4.5));
        el.style.transform = `scaleX(${level})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [frameRef, active]);

  return (
    <div
      role="meter"
      aria-label="Microphone input level"
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-3 w-full overflow-hidden rounded-full border border-[var(--ss-border)] bg-[var(--ss-surface-active)] ${className}`.trim()}
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left rounded-full bg-[var(--ss-hit)] will-change-transform"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
