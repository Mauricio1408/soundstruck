import type { HTMLAttributes, ReactNode } from "react";

export type ChipTone = "neutral" | "hit" | "live" | "coach" | "target" | "close" | "miss";

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
  children: ReactNode;
}

const TONE_CLASSES: Record<ChipTone, string> = {
  neutral:
    "bg-[var(--ss-surface)] text-[var(--ss-text-muted)] border-[var(--ss-border)]",
  hit:
    "bg-[color-mix(in_srgb,var(--ss-hit)_16%,transparent)] text-[var(--ss-hit)] border-[color-mix(in_srgb,var(--ss-hit)_34%,transparent)]",
  live:
    "bg-[color-mix(in_srgb,var(--ss-live)_18%,transparent)] text-[var(--ss-live)] border-[color-mix(in_srgb,var(--ss-live)_38%,transparent)]",
  coach:
    "bg-[color-mix(in_srgb,var(--ss-coach)_18%,transparent)] text-[var(--ss-coach)] border-[color-mix(in_srgb,var(--ss-coach)_36%,transparent)]",
  target:
    "bg-[color-mix(in_srgb,var(--ss-target)_16%,transparent)] text-[var(--ss-target)] border-[color-mix(in_srgb,var(--ss-target)_34%,transparent)]",
  close:
    "bg-[color-mix(in_srgb,var(--ss-close)_16%,transparent)] text-[var(--ss-close)] border-[color-mix(in_srgb,var(--ss-close)_34%,transparent)]",
  miss:
    "bg-[color-mix(in_srgb,var(--ss-miss)_16%,transparent)] text-[var(--ss-miss)] border-[color-mix(in_srgb,var(--ss-miss)_34%,transparent)]",
};

export function Chip({ tone = "neutral", className = "", children, ...props }: ChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[length:var(--ss-text-xs)] font-medium leading-none select-none ${TONE_CLASSES[tone]} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
}
