import { CircleHelp, Loader2, LogOut, Mic, MicOff, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Chip } from "../../components/Chip";
import { Logo } from "../../components/Logo";
import { SyncNotice } from "../../components/SyncNotice";
import { useApp } from "../../state/AppProvider";
import { useAuth } from "../../state/AuthProvider";
import { BottomSheet } from "./BottomSheet";
import { ShortcutsSheet } from "./ShortcutsSheet";
import { Stage } from "./Stage";
import { StudioRail, StudioRailTabs } from "./StudioRail";
import { StudioSessionProvider, useStudioSession } from "./useStudioSession";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.closest('[contenteditable=""], [contenteditable="true"], [role="textbox"]') !== null;
}

function isArrowNavControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const role = target.getAttribute("role");
  return role === "tab" || role === "radio" || role === "slider";
}

function StudioWorkspace() {
  const { pitch, media, startMic } = useApp();
  const { user, signOut } = useAuth();
  const {
    state,
    streak,
    sheetExpanded,
    shortcutsOpen,
    togglePlay,
    toggleRecord,
    stopSession,
    stepSong,
    setShortcutsOpen,
    setSheetExpanded,
  } = useStudioSession();

  const singing = state.phase === "singing";
  const showLiveBadge = singing || media.recording;
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true,
  );

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  // Global Studio keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Escape") {
        if (shortcutsOpen) {
          e.preventDefault();
          setShortcutsOpen(false);
        } else if (sheetExpanded) {
          e.preventDefault();
          setSheetExpanded(false);
        } else if (!isEditableElement(e.target)) {
          e.preventDefault();
          stopSession();
        }
        return;
      }

      if (shortcutsOpen) {
        if (e.key === "?" && !e.repeat) {
          e.preventDefault();
          setShortcutsOpen(false);
        }
        return;
      }

      if (isEditableElement(e.target) || e.repeat) return;

      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        togglePlay();
        return;
      }

      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        toggleRecord();
        return;
      }

      if (e.key === "ArrowLeft") {
        if (isArrowNavControl(e.target)) {
          return;
        }
        e.preventDefault();
        stepSong(-1);
        return;
      }

      if (e.key === "ArrowRight") {
        if (isArrowNavControl(e.target)) {
          return;
        }
        e.preventDefault();
        stepSong(1);
        return;
      }

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    shortcutsOpen,
    sheetExpanded,
    setShortcutsOpen,
    setSheetExpanded,
    stopSession,
    togglePlay,
    toggleRecord,
    stepSong,
  ]);

  const handleToggleMic = () => {
    if (pitch.status === "requesting") return;
    if (pitch.status === "on") pitch.stop();
    else startMic();
  };

  const micLabel =
    pitch.status === "on"
      ? "Mic on"
      : pitch.status === "requesting"
        ? "Starting…"
        : pitch.status === "denied" || pitch.status === "error"
          ? "Mic blocked"
          : "Mic off";

  const alertMessage =
    media.error ??
    (pitch.status === "denied" || pitch.status === "unavailable" || pitch.status === "error"
      ? pitch.errorMessage
      : null);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--ss-bg)] p-3 sm:p-4 gap-3 text-[var(--ss-text)]">
      {/* Top Bar */}
      <header className="flex shrink-0 items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            aria-label="SoundStruck home"
            className="inline-flex min-h-[var(--ss-tap)] items-center rounded-[var(--ss-radius-sm)] px-1"
          >
            <Logo className="max-sm:[&>span]:hidden" />
          </Link>

          {showLiveBadge && (
            <Chip tone="live">
              <span className="h-2 w-2 rounded-full bg-[var(--ss-live)] animate-pulse" />
              Live
            </Chip>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {streak > 0 && (
            <Chip tone="hit" className={`whitespace-nowrap ${showLiveBadge ? "max-sm:hidden" : ""}`}>
              <span aria-hidden="true">🔥</span>
              <span className="sm:hidden">{streak}</span>
              <span className="hidden sm:inline">{streak}-day streak</span>
            </Chip>
          )}

          {/* Mic status pill */}
          <button
            type="button"
            onClick={handleToggleMic}
            aria-pressed={pitch.status === "on"}
            aria-label={pitch.status === "on" ? "Turn off microphone" : "Turn on microphone"}
            className={`inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-[length:var(--ss-text-xs)] font-medium transition-colors duration-[var(--ss-dur-fast)] cursor-pointer sm:px-3.5 ${
              pitch.status === "on"
                ? "border-[color-mix(in_srgb,var(--ss-hit)_40%,transparent)] bg-[color-mix(in_srgb,var(--ss-hit)_14%,transparent)] text-[var(--ss-hit)]"
                : pitch.status === "denied" || pitch.status === "error"
                  ? "border-[color-mix(in_srgb,var(--ss-miss)_40%,transparent)] bg-[color-mix(in_srgb,var(--ss-miss)_14%,transparent)] text-[var(--ss-miss)]"
                  : "border-[var(--ss-border)] bg-[var(--ss-surface)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)]"
            }`}
          >
            {pitch.status === "requesting" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : pitch.status === "on" ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">{micLabel}</span>
          </button>

          {/* Keyboard shortcuts "?" trigger */}
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center rounded-full border border-[var(--ss-border)] bg-[var(--ss-surface)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] transition-colors duration-[var(--ss-dur-fast)] cursor-pointer"
          >
            <CircleHelp className="h-4 w-4" />
          </button>

          {user && (
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              title={user.displayName || user.email || "Sign out"}
              className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center gap-1.5 rounded-full border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3 py-1.5 text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] transition-colors duration-[var(--ss-dur-fast)] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline max-w-[110px] truncate">
                {user.displayName?.split(" ")[0] || "Sign out"}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Dismissible media / mic error banner */}
      {alertMessage && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border border-[color-mix(in_srgb,var(--ss-miss)_36%,transparent)] bg-[color-mix(in_srgb,var(--ss-miss)_12%,transparent)] px-3.5 py-2 text-[length:var(--ss-text-xs)] text-[var(--ss-miss)]"
        >
          <span>{alertMessage}</span>
          {media.error && (
            <button
              type="button"
              onClick={media.clearError}
              aria-label="Dismiss error"
              className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] -my-2 -mr-2 items-center justify-center rounded-[var(--ss-radius-sm)] hover:bg-[var(--ss-surface)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      <SyncNotice className="shrink-0" />

      {/* 2-Zone Studio Layout (Desktop: Stage + 320px Right Rail; <1024px: Full Stage + BottomSheet) */}
      <main className="flex min-h-0 flex-1 gap-[var(--ss-gap)] pb-[18dvh] lg:pb-0">
        <Stage />
        {isDesktop && <StudioRail />}
      </main>

      {/* Mobile / Tablet Bottom Sheet */}
      {!isDesktop && (
        <BottomSheet>
          <StudioRailTabs onTabActivated={() => setSheetExpanded(true)} />
        </BottomSheet>
      )}

      <ShortcutsSheet />
    </div>
  );
}

export function StudioScreen() {
  return (
    <StudioSessionProvider>
      <StudioWorkspace />
    </StudioSessionProvider>
  );
}
