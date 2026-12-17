import { forwardRef, type ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "live";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--ss-coach)] text-[var(--ss-text)] hover:brightness-110 border border-transparent",
  secondary:
    "bg-[var(--ss-surface)] text-[var(--ss-text)] hover:bg-[var(--ss-surface-hover)] border border-[var(--ss-border)]",
  ghost:
    "bg-transparent text-[var(--ss-text-muted)] hover:text-[var(--ss-text)] hover:bg-[var(--ss-surface)] border border-transparent",
  live:
    "bg-[var(--ss-live)] text-[var(--ss-text)] hover:brightness-110 border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[var(--ss-tap)] px-3.5 py-2 text-[length:var(--ss-text-xs)] rounded-[var(--ss-radius-sm)] gap-1.5",
  md: "min-h-[var(--ss-tap)] px-4 py-2.5 text-[length:var(--ss-text-sm)] rounded-[var(--ss-radius-md)] gap-2",
  lg: "min-h-[var(--ss-tap)] px-6 py-3 text-[length:var(--ss-text-md)] rounded-[var(--ss-radius-md)] gap-2.5",
  icon: "min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] p-2.5 rounded-[var(--ss-radius-md)]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className = "", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center font-medium select-none cursor-pointer active:scale-[0.97] transition-[transform,background-color,border-color,color,opacity,filter] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] disabled:opacity-45 disabled:pointer-events-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    />
  );
});
