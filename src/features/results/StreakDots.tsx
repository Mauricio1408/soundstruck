import { motion, useReducedMotion } from "motion/react";

export interface StreakDotsProps {
  days: { day: string; practised: boolean }[];
}

function dayInitial(dayKey: string): string {
  const parsed = new Date(`${dayKey}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return "•";
  return parsed.toLocaleDateString(undefined, { weekday: "narrow" });
}

export function StreakDots({ days }: StreakDotsProps) {
  const reduceMotion = useReducedMotion();
  const practisedCount = days.filter((d) => d.practised).length;

  return (
    <div
      role="img"
      aria-label={`Practised ${practisedCount} of the last ${days.length} days`}
      className="flex items-center justify-between gap-2 sm:gap-3"
    >
      {days.map((d, i) => {
        const isToday = i === days.length - 1;
        return (
          <motion.div
            key={d.day}
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
              delay: reduceMotion ? 0 : i * 0.035,
            }}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`h-4 w-4 sm:h-5 sm:w-5 rounded-full transition-colors duration-[var(--ss-dur-fast)] ${
                d.practised
                  ? "bg-[var(--ss-hit)]"
                  : "border border-[var(--ss-border-strong)] bg-[var(--ss-surface)]"
              } ${
                isToday
                  ? "ring-2 ring-[var(--ss-target)] ring-offset-2 ring-offset-[var(--ss-bg-raised)]"
                  : ""
              }`}
            />
            <span
              className={`ss-mono text-[length:var(--ss-text-xs)] ${
                isToday
                  ? "font-semibold text-[var(--ss-text)]"
                  : "text-[var(--ss-text-faint)]"
              }`}
            >
              {dayInitial(d.day)}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}
