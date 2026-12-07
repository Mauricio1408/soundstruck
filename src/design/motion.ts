// Shared Motion presets so every screen moves the same way.
import type { Transition, Variants } from "motion/react";

/** Things you touch: buttons, toggles, chips, the blob. */
export const springSnappy: Transition = { type: "spring", stiffness: 520, damping: 34, mass: 0.8 };
/** Larger surfaces: sheets, cards, page content. */
export const springSoft: Transition = { type: "spring", stiffness: 260, damping: 30 };
/** Things that enter or leave without being touched. */
export const easeOut: Transition = { duration: 0.32, ease: [0.22, 1, 0.36, 1] };

/** Page-level enter/exit for route transitions. */
export const page: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: easeOut },
  exit: { opacity: 0, y: -8, transition: { duration: 0.18, ease: [0.65, 0, 0.35, 1] } },
};

/** Stagger children by 40ms; keep lists under ~8 items so the tail doesn't drag. */
export const stagger: Variants = {
  animate: { transition: { staggerChildren: 0.04, delayChildren: 0.06 } },
};

export const rise: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: easeOut },
};

/** Press feedback for any pressable surface. */
export const press = { whileTap: { scale: 0.97 }, transition: springSnappy } as const;
