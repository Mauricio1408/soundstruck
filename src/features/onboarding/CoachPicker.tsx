import { Volume2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useRef, type KeyboardEvent } from "react";
import { personas, speakAs } from "../../content/personas";
import { press, springSnappy } from "../../design/motion";

export interface CoachPickerProps {
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function CoachPicker({ selectedId, onSelect }: CoachPickerProps) {
  const shouldReduceMotion = useReducedMotion();
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    let nextIndex = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = (index + 1) % personas.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = (index - 1 + personas.length) % personas.length;
    } else {
      return;
    }

    e.preventDefault();
    const nextPersona = personas[nextIndex];
    onSelect(nextPersona.id);
    radioRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Choose your vocal coach"
      className="grid w-full grid-cols-1 gap-4 sm:grid-cols-3"
    >
      {personas.map((persona, index) => {
        const isSelected = selectedId === persona.id;
        const tabIndex = isSelected || (!selectedId && index === 0) ? 0 : -1;

        return (
          <motion.div
            key={persona.id}
            animate={{ scale: shouldReduceMotion ? 1 : isSelected ? 1.02 : 1 }}
            transition={shouldReduceMotion ? { duration: 0.12 } : springSnappy}
            style={
              isSelected
                ? {
                    boxShadow: `0 0 0 2px ${persona.color}`,
                    borderColor: persona.color,
                  }
                : undefined
            }
            className={`relative flex flex-col rounded-[var(--ss-radius-lg)] border bg-[var(--ss-bg-raised)] transition-colors duration-[var(--ss-dur-fast)] ${
              isSelected
                ? "bg-[var(--ss-surface-hover)]"
                : "border-[var(--ss-border)] hover:border-[var(--ss-border-strong)] hover:bg-[var(--ss-surface)]"
            }`}
          >
            <button
              ref={(el) => {
                radioRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-labelledby={`coach-name-${persona.id}`}
              tabIndex={tabIndex}
              onClick={() => onSelect(persona.id)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              className="flex flex-1 cursor-pointer flex-col items-center gap-3 rounded-t-[var(--ss-radius-lg)] px-5 pt-6 pb-4 text-center focus-visible:outline-none"
            >
              <div className="flex h-24 w-24 items-center justify-center">
                <persona.Illustration size={88} />
              </div>
              <div className="flex flex-col gap-1">
                <span
                  id={`coach-name-${persona.id}`}
                  className="ss-display text-[length:var(--ss-text-lg)] font-bold text-[var(--ss-text)]"
                >
                  {persona.name}
                </span>
                <span className="text-[length:var(--ss-text-sm)] text-[var(--ss-text-muted)]">
                  {persona.tagline}
                </span>
              </div>
            </button>

            <div className="flex justify-center px-5 pb-5">
              <motion.button
                type="button"
                aria-label={`Hear ${persona.name}'s voice`}
                onClick={() => speakAs(persona, `Hi! I'm ${persona.name}. Let's find your voice.`)}
                {...(shouldReduceMotion ? {} : press)}
                className="inline-flex min-h-[var(--ss-tap)] cursor-pointer items-center justify-center gap-2 rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)] transition-colors duration-[var(--ss-dur-fast)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)]"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hear me</span>
              </motion.button>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
