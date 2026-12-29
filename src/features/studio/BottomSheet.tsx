import { motion, useReducedMotion, type PanInfo } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { springSoft } from "../../design/motion";
import { useStudioSession } from "./useStudioSession";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface BottomSheetProps {
  children: ReactNode;
}

// Snap points at 18% (peek) and 70% (expanded) of viewport height below 1024px.
export function BottomSheet({ children }: BottomSheetProps) {
  const { sheetExpanded, setSheetExpanded, shortcutsOpen } = useStudioSession();
  const shouldReduceMotion = useReducedMotion();
  const sheetRef = useRef<HTMLElement | null>(null);
  const handleBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasExpandedRef = useRef(false);
  const [vh, setVh] = useState(() =>
    typeof window !== "undefined" ? window.innerHeight : 800,
  );

  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Move focus into the expanded sheet and restore it when collapsed
  useEffect(() => {
    if (sheetExpanded && !wasExpandedRef.current) {
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (active && sheetRef.current && !sheetRef.current.contains(active)) {
        prevFocusRef.current = active;
        handleBtnRef.current?.focus();
      }
    } else if (!sheetExpanded && wasExpandedRef.current) {
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      } else {
        handleBtnRef.current?.focus();
      }
    }
    wasExpandedRef.current = sheetExpanded;
  }, [sheetExpanded]);

  // Trap Tab inside the sheet while expanded (unless ShortcutsSheet is open above it)
  useEffect(() => {
    if (!sheetExpanded || shortcutsOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const container = sheetRef.current;
      if (!container) return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) return;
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
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sheetExpanded, shortcutsOpen]);

  // Sheet height is 70% of viewport; sliding down by (0.70 - 0.18) = 52% leaves 18% visible.
  const peekTranslateY = Math.round(vh * 0.52);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.velocity.y < -220 || info.offset.y < -80) {
      setSheetExpanded(true);
    } else if (info.velocity.y > 220 || info.offset.y > 80) {
      setSheetExpanded(false);
    }
  };

  return (
    <>
      {sheetExpanded && (
        <motion.button
          type="button"
          tabIndex={-1}
          aria-label="Collapse studio sheet backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => setSheetExpanded(false)}
          className="fixed inset-0 z-20 bg-black/50 lg:hidden"
        />
      )}

      <motion.section
        ref={sheetRef}
        aria-label="Studio controls sheet"
        drag={shouldReduceMotion ? false : "y"}
        dragConstraints={{ top: 0, bottom: peekTranslateY }}
        dragElastic={0.06}
        onDragEnd={handleDragEnd}
        animate={{ y: sheetExpanded ? 0 : peekTranslateY }}
        transition={shouldReduceMotion ? { duration: 0.14 } : springSoft}
        className="fixed inset-x-0 bottom-0 z-30 flex h-[70dvh] flex-col rounded-t-[var(--ss-radius-xl)] border-t border-[var(--ss-border-strong)] bg-[var(--ss-bg-raised)] px-4 pb-4 shadow-2xl lg:hidden"
      >
        <button
          ref={handleBtnRef}
          type="button"
          onClick={() => setSheetExpanded((prev) => !prev)}
          aria-expanded={sheetExpanded}
          aria-label={sheetExpanded ? "Collapse studio panel" : "Expand studio panel"}
          className="flex min-h-[var(--ss-tap)] w-full shrink-0 flex-col items-center justify-center gap-1 cursor-pointer"
        >
          <span className="h-1.5 w-11 rounded-full bg-[var(--ss-border-strong)]" />
        </button>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      </motion.section>
    </>
  );
}
