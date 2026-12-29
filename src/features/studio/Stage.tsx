import { Download, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { Chip } from "../../components/Chip";
import { PitchWave } from "../../components/PitchWave";
import { VoiceBlob } from "../../components/VoiceBlob";
import { lessons } from "../../content/lessons";
import { getTimedNotes } from "../../content/songs";
import { easeOut } from "../../design/motion";
import { useApp } from "../../state/AppProvider";
import { CentsNeedle } from "./CentsNeedle";
import { CountIn } from "./CountIn";
import { LyricsTrack } from "./LyricsTrack";
import { Transport } from "./Transport";
import { useStudioSession } from "./useStudioSession";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Stage() {
  const { pitch, media } = useApp();
  const {
    state,
    song,
    duration,
    targetFreq,
    countValue,
    coach,
    coachBubble,
    cameraAsBackground,
    elapsedRef,
    liveFeedbackRef,
    blobTintRef,
    seekTo,
  } = useStudioSession();

  const shouldReduceMotion = useReducedMotion();
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  const singing = state.phase === "singing";
  const countingDown = state.phase === "countdown";
  const micOn = pitch.status === "on";
  const timedNotes = useMemo(() => getTimedNotes(song), [song]);

  const activeLesson = useMemo(
    () => (state.lessonId !== null ? lessons.find((l) => l.id === state.lessonId) ?? null : null),
    [state.lessonId],
  );

  useEffect(() => {
    const v = bgVideoRef.current;
    if (v && media.cameraStream && cameraAsBackground && media.cameraOn) {
      v.srcObject = media.cameraStream;
      v.play().catch(() => {});
    }
    return () => {
      if (v) v.srcObject = null;
    };
  }, [media.cameraStream, media.cameraOn, cameraAsBackground]);

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, state.elapsed / duration)) : 0;
  const hasRecordedVideo = media.recordedMime.toLowerCase().includes("video");

  return (
    <section
      aria-label="Vocal stage"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-[var(--ss-radius-lg)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-4 sm:p-6"
    >
      {/* Background camera stream when stage-camera is enabled (mirrored for selfie view) */}
      {cameraAsBackground && media.cameraOn && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <video
            ref={bgVideoRef}
            muted
            playsInline
            className="h-full w-full -scale-x-100 object-cover"
          />
          <div className="absolute inset-0 bg-[var(--ss-bg)]/70" />
        </div>
      )}

      {/* 1. Song title + progress scrubber */}
      <div className="relative z-20 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <h1 className="ss-display truncate text-[length:var(--ss-text-xl)] font-bold text-[var(--ss-text)]">
              {song.title}
            </h1>
            {song.artist && (
              <span className="truncate text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
                {song.artist}
              </span>
            )}
            {activeLesson && <Chip tone="coach">{activeLesson.name}</Chip>}
          </div>
          <span className="ss-mono text-[length:var(--ss-text-xs)] text-[var(--ss-text-faint)]">
            {song.bpm} BPM
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="ss-mono w-9 text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
            {formatTime(state.elapsed)}
          </span>
          <div className="relative flex flex-1 items-center">
            <div className="pointer-events-none h-1.5 w-full overflow-hidden rounded-full bg-[var(--ss-surface-active)]">
              <div
                className="h-full rounded-full bg-[var(--ss-target)] origin-left"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, Number(duration.toFixed(2)))}
              step={0.05}
              value={Math.min(duration, state.elapsed)}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label="Song progress"
              className="absolute left-0 top-1/2 h-[var(--ss-tap)] w-full -translate-y-1/2 cursor-pointer opacity-0"
            />
          </div>
          <span className="ss-mono w-9 text-right text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
            {formatTime(duration)}
          </span>
        </div>

        {song.attribution && (
          <p className="truncate text-[10px] text-[var(--ss-text-faint)]">{song.attribution}</p>
        )}
      </div>

      {/* 2. Center stage: VoiceBlob + Coach speech bubble + CountIn */}
      <div className="relative z-10 my-1 flex min-h-0 flex-1 flex-col items-center justify-center">
        <div
          className={`flex min-h-0 flex-1 items-center justify-center transition-opacity duration-[var(--ss-dur-slow)] ${
            cameraAsBackground && media.cameraOn
              ? "opacity-45 scale-75"
              : "scale-[0.62] sm:scale-[0.78] xl:scale-90"
          }`}
        >
          <VoiceBlob
            active={singing || countingDown}
            tintRef={blobTintRef}
            levelRef={pitch.frameRef}
          />
        </div>

        {/* Throttled Coach Bubble */}
        <div
          className="pointer-events-none relative z-10 flex w-full shrink-0 items-center justify-center gap-3 pt-1 lg:absolute lg:bottom-2 lg:left-0 lg:right-0 lg:justify-between lg:pt-0"
          aria-live="polite"
        >
          <div className="inline-flex items-center gap-2.5 rounded-[var(--ss-radius-md)] border border-[var(--ss-border-strong)] bg-[var(--ss-bg)]/85 px-3 py-2 backdrop-blur-md">
            <coach.Illustration size={32} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: coach.color }}
                />
                <span className="text-[11px] font-semibold text-[var(--ss-text-muted)]">
                  {coach.name}
                </span>
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={coachBubble}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={shouldReduceMotion ? { duration: 0.1 } : easeOut}
                  className="max-w-[240px] sm:max-w-[320px] truncate text-[length:var(--ss-text-xs)] text-[var(--ss-text)]"
                >
                  {coachBubble}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </div>

        <CountIn count={countValue} />
      </div>

      {/* 3. Lyrics track + 4. PitchWave piano roll & CentsNeedle + 5. Transport */}
      <div className="relative z-20 flex flex-col gap-3">
        <LyricsTrack />

        <div className="flex h-24 sm:h-28 items-stretch gap-2.5">
          <div className="relative flex-1 overflow-hidden rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg)]/75">
            <PitchWave
              playing={singing}
              micOn={micOn}
              targetFreq={targetFreq}
              frameRef={pitch.frameRef}
              timedNotes={timedNotes}
              melody={song.melody}
              bpm={song.bpm}
              elapsed={state.elapsed}
              elapsedRef={elapsedRef}
            />
            {!micOn && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center border-t border-[var(--ss-border)] bg-[var(--ss-bg)]/90 px-3 py-1.5 backdrop-blur-xs">
                <span className="text-[11px] text-[var(--ss-text-muted)]">
                  Turn on Mic in the top bar to score your pitch
                </span>
              </div>
            )}
          </div>

          <CentsNeedle liveRef={liveFeedbackRef} active={singing && micOn} />
        </div>

        {/* Instant In-Studio Recording Review Bar (appears right after stopping a recording) */}
        {!media.recording && media.recordedUrl && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-[var(--ss-radius-md)] border border-[var(--ss-border-strong)] bg-[var(--ss-bg)]/90 px-3 py-2">
            {hasRecordedVideo ? (
              <video
                src={media.recordedUrl}
                controls
                playsInline
                className="h-14 w-24 shrink-0 rounded-[var(--ss-radius-sm)] bg-black object-cover"
              />
            ) : (
              <audio src={media.recordedUrl} controls className="h-8 min-w-[180px] flex-1" />
            )}
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={media.downloadRecording}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ss-text)] hover:bg-[var(--ss-surface-hover)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Save {hasRecordedVideo ? "video" : "audio"}
              </button>
              <button
                type="button"
                onClick={media.clearRecording}
                aria-label="Dismiss recording"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--ss-radius-sm)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface)] hover:text-[var(--ss-text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <Transport />
      </div>
    </section>
  );
}
