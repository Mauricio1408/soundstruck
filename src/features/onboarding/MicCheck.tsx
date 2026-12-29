import { Check, Headphones, Loader2, Mic, Speaker } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/Button";
import { press } from "../../design/motion";
import { useApp, type MicMode } from "../../state/AppProvider";
import { LevelMeter } from "./LevelMeter";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export function hzToNoteAndCents(hz: number): { note: string; cents: number } {
  const midi = 69 + 12 * Math.log2(hz / 440);
  const rounded = Math.round(midi);
  const cents = Math.round((midi - rounded) * 100);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return { note: `${name}${octave}`, cents };
}

export interface MicCheckProps {
  onComplete: () => void;
  onSkip: () => void;
}

const MODES: { id: MicMode; label: string }[] = [
  { id: "headphones", label: "Headphones" },
  { id: "speakers", label: "Speakers" },
];

export function MicCheck({ onComplete, onSkip }: MicCheckProps) {
  const { micMode, setMicMode, startMic, pitch } = useApp();
  const shouldReduceMotion = useReducedMotion();

  const [noteDisplay, setNoteDisplay] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  const lastUiUpdateRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const voicedMsRef = useRef(0);
  const verifiedRef = useRef(false);
  const modeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { status: pitchStatus, subscribe: subscribePitch } = pitch;

  useEffect(() => {
    if (pitchStatus === "off") {
      startMic();
    }
  }, [pitchStatus, startMic]);

  useEffect(() => {
    if (pitchStatus !== "on") {
      setNoteDisplay(null);
      return;
    }

    lastFrameTimeRef.current = performance.now();

    return subscribePitch((frame) => {
      const now = performance.now();
      const dt = Math.min(100, Math.max(0, now - lastFrameTimeRef.current));
      lastFrameTimeRef.current = now;

      const voiced = frame.clarity >= 0.8 && frame.hz > 0;
      if (voiced && !verifiedRef.current) {
        voicedMsRef.current += dt;
        if (voicedMsRef.current >= 1000) {
          verifiedRef.current = true;
          setVerified(true);
        }
      }

      if (now - lastUiUpdateRef.current >= 100) {
        lastUiUpdateRef.current = now;
        if (voiced) {
          const { note, cents } = hzToNoteAndCents(frame.hz);
          const sign = cents >= 0 ? `+${cents}` : `${cents}`;
          setNoteDisplay(`${note} · ${sign}¢`);
        } else {
          setNoteDisplay(null);
        }
      }
    });
  }, [pitchStatus, subscribePitch]);

  const handleSelectMode = (nextMode: MicMode) => {
    if (nextMode !== micMode) {
      setMicMode(nextMode);
    }
    startMic(nextMode);
  };

  const handleModeKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "ArrowUp" && e.key !== "ArrowDown") {
      return;
    }
    e.preventDefault();
    const nextIndex = (index + 1) % MODES.length;
    const nextMode = MODES[nextIndex].id;
    handleSelectMode(nextMode);
    modeRefs.current[nextIndex]?.focus();
  };

  const hasError =
    pitch.status === "denied" || pitch.status === "unavailable" || pitch.status === "error";

  return (
    <div className="flex w-full max-w-lg flex-col items-center gap-6">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="ss-display text-[length:var(--ss-text-2xl)] font-bold text-[var(--ss-text)]">
          Hum any note.
        </h1>
        <p className="text-[length:var(--ss-text-sm)] text-[var(--ss-text-muted)]">
          Let&apos;s make sure your microphone can hear you clearly.
        </p>
      </div>

      {/* Segmented control: Headphones / Speakers */}
      <div className="flex w-full flex-col items-center gap-2">
        <div
          role="radiogroup"
          aria-label="Audio output mode"
          className="inline-grid w-full max-w-xs grid-cols-2 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-1"
        >
          {MODES.map((m, idx) => {
            const selected = micMode === m.id;
            return (
              <button
                key={m.id}
                ref={(el) => {
                  modeRefs.current[idx] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={m.label}
                tabIndex={selected ? 0 : -1}
                onClick={() => handleSelectMode(m.id)}
                onKeyDown={(e) => handleModeKeyDown(idx, e)}
                className={`inline-flex min-h-[var(--ss-tap)] cursor-pointer items-center justify-center gap-2 rounded-[var(--ss-radius-sm)] px-3 py-2 text-[length:var(--ss-text-sm)] font-medium transition-colors duration-[var(--ss-dur-fast)] ${
                  selected
                    ? "bg-[var(--ss-surface-active)] text-[var(--ss-text)]"
                    : "text-[var(--ss-text-muted)] hover:text-[var(--ss-text)]"
                }`}
              >
                {m.id === "headphones" ? (
                  <Headphones className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Speaker className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
        <p className="text-center text-[length:var(--ss-text-xs)] text-[var(--ss-text-faint)]">
          Speakers mode stops the guide melody from being scored as your voice.
        </p>
      </div>

      {/* Live Meter & Status Card */}
      <div className="flex w-full flex-col gap-4 rounded-[var(--ss-radius-lg)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-5">
        {pitch.status === "requesting" && (
          <div className="flex items-center justify-center gap-2.5 py-4 text-[length:var(--ss-text-sm)] text-[var(--ss-text-muted)]">
            <Loader2
              className={`h-4 w-4 ${shouldReduceMotion ? "" : "animate-spin"}`.trim()}
              aria-hidden="true"
            />
            <span>Starting microphone…</span>
          </div>
        )}

        {hasError && (
          <div
            role="alert"
            className="flex flex-col items-start gap-3 rounded-[var(--ss-radius-md)] border border-[color-mix(in_srgb,var(--ss-miss)_36%,transparent)] bg-[color-mix(in_srgb,var(--ss-miss)_12%,transparent)] p-4 text-[length:var(--ss-text-sm)] text-[var(--ss-miss)]"
          >
            <p>{pitch.errorMessage ?? "Unable to access your microphone."}</p>
            <Button variant="secondary" size="sm" onClick={() => startMic()}>
              Try again
            </Button>
          </div>
        )}

        {pitch.status === "off" && (
          <div className="flex flex-col items-center gap-3 py-3">
            <Button variant="secondary" onClick={() => startMic()}>
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>Start microphone</span>
            </Button>
          </div>
        )}

        {pitch.status === "on" && (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[length:var(--ss-text-sm)]">
                {verified ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ss-hit)]">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Mic ready</span>
                  </span>
                ) : (
                  <span className="text-[var(--ss-text-muted)]">Listening…</span>
                )}
              </div>

              <span
                aria-live="polite"
                className="ss-mono min-w-[6.5rem] text-right text-[length:var(--ss-text-md)] font-medium text-[var(--ss-text)]"
              >
                {noteDisplay ?? "—"}
              </span>
            </div>

            <LevelMeter frameRef={pitch.frameRef} active={pitch.status === "on"} />
          </>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
        <motion.button
          type="button"
          onClick={onComplete}
          {...(shouldReduceMotion ? {} : press)}
          className="inline-flex min-h-[var(--ss-tap)] w-full cursor-pointer items-center justify-center rounded-[var(--ss-radius-md)] bg-[var(--ss-coach)] px-6 py-3 text-[length:var(--ss-text-md)] font-semibold text-[var(--ss-text)] transition-[filter] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] hover:brightness-110 sm:w-auto"
        >
          Enter studio
        </motion.button>

        <Button variant="ghost" size="lg" onClick={onSkip} className="w-full sm:w-auto">
          Skip for now
        </Button>
      </div>
    </div>
  );
}
