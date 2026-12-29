import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { easeOut } from "../../design/motion";

export interface CountInProps {
  count: number | null;
}

export function CountIn({ count }: CountInProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {count !== null && count > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[var(--ss-radius-lg)] bg-[color-mix(in_srgb,var(--ss-bg)_72%,transparent)] backdrop-blur-xs"
          aria-live="assertive"
        >
          <AnimatePresence mode="wait">
            <motion.span
              key={count}
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { scale: 1.4, opacity: 0 }
              }
              animate={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { scale: 1, opacity: 1 }
              }
              exit={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { scale: 0.88, opacity: 0 }
              }
              transition={shouldReduceMotion ? { duration: 0.12 } : easeOut}
              className="ss-display text-[length:var(--ss-text-hero)] font-extrabold text-[var(--ss-live)]"
            >
              {count}
            </motion.span>
          </AnimatePresence>
          <span className="mt-2 text-[length:var(--ss-text-xs)] font-medium uppercase tracking-widest text-[var(--ss-text-muted)]">
            Count-in
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
