export interface LogoProps {
  className?: string;
}

export function Logo({ className = "" }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`.trim()}>
      <img
        src="/soundstruck-favicon.svg"
        alt=""
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-[var(--ss-radius-sm)]"
      />
      <span className="ss-display text-[length:var(--ss-text-lg)] font-bold text-[var(--ss-text)]">
        SoundStruck
      </span>
    </span>
  );
}
