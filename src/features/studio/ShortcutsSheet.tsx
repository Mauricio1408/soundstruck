import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { easeOut } from "../../design/motion";
import { useStudioSession } from "./useStudioSession";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SHORTCUTS = [
  { keys: ["Space"], action: "Play or pause session" },
  { keys: ["R"], action: "Start or stop recording" },
  { keys: ["Esc"], action: "Stop session & reset clock" },
  { keys: ["←", "→"], action: "Previous or next song" },
  { keys: ["?"], action: "Toggle keyboard shortcuts" },
];

export function ShortcutsSheet() {
  const { shortcutsOpen, setShortcutsOpen } = useStudioSession();
  const shouldReduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!shortcutsOpen) return;

    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !container.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [shortcutsOpen]);

  return (
    <AnimatePresence>
      {shortcutsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => setShortcutsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-dialog-title"
            tabIndex={-1}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
            transition={shouldReduceMotion ? { duration: 0.12 } : easeOut}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--ss-radius-lg)] border border-[var(--ss-border-strong)] bg-[var(--ss-bg-raised)] p-5 text-[var(--ss-text)] shadow-2xl outline-none"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="shortcuts-dialog-title"
                className="ss-display text-[length:var(--ss-text-lg)] font-bold"
              >
                Keyboard Shortcuts
              </h2>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close keyboard shortcuts"
                className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] -mr-2 -my-2 items-center justify-center rounded-[var(--ss-radius-md)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ul className="mt-4 divide-y divide-[var(--ss-border)]">
              {SHORTCUTS.map((item) => (
                <li
                  key={item.action}
                  className="flex items-center justify-between gap-4 py-2.5 text-[length:var(--ss-text-sm)]"
                >
                  <span className="text-[var(--ss-text-muted)]">{item.action}</span>
                  <span className="flex items-center gap-1.5">
                    {item.keys.map((k) => (
                      <kbd
                        key={k}
                        className="ss-mono inline-flex min-w-7 items-center justify-center rounded-[var(--ss-radius-sm)] border border-[var(--ss-border-strong)] bg-[var(--ss-surface)] px-2 py-1 text-[length:var(--ss-text-xs)] text-[var(--ss-text)]"
                      >
                        {k}
                      </kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
