import { CloudOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "../state/AppProvider";

/** Saving normally takes a moment, so only speak up when it hasn't worked by then. */
const PATIENCE_MS = 5000;

export function SyncNotice({ className = "" }: { className?: string }) {
  const { syncState, retrySync } = useApp();
  const waiting = syncState !== "saved";
  const [show, setShow] = useState(false);
  const [trying, setTrying] = useState(false);

  useEffect(() => {
    if (!waiting) {
      setShow(false);
      return;
    }
    const id = setTimeout(() => setShow(true), PATIENCE_MS);
    return () => clearTimeout(id);
  }, [waiting]);

  const handleRetry = async () => {
    setTrying(true);
    // Offline, Firebase waits for a connection instead of failing.
    await Promise.race([retrySync(), new Promise((r) => setTimeout(r, PATIENCE_MS))]);
    setTrying(false);
  };

  return (
    <div role="status" className={show ? className : ""}>
      {show && (
        <div className="flex items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border border-[color-mix(in_srgb,var(--ss-close)_36%,transparent)] bg-[color-mix(in_srgb,var(--ss-close)_12%,transparent)] py-1 pl-3.5 pr-1 text-left text-[length:var(--ss-text-xs)] text-[var(--ss-text)]">
          <span className="flex items-center gap-2.5 py-1.5">
            <CloudOff aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--ss-close)]" />
            {syncState === "tab-only"
              ? "Your latest practice isn’t saved yet. Keep this tab open."
              : "Your latest practice isn’t in your account yet. It’s safe in this browser."}
          </span>
          <button
            type="button"
            onClick={() => void handleRetry()}
            disabled={trying}
            className="inline-flex min-h-[var(--ss-tap)] shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--ss-radius-sm)] px-3 font-semibold hover:bg-[var(--ss-surface-hover)] disabled:cursor-default disabled:opacity-70"
          >
            {trying && <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />}
            {trying ? "Trying…" : "Try again"}
          </button>
        </div>
      )}
    </div>
  );
}
