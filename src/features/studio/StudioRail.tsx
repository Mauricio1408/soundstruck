import {
  Camera,
  CameraOff,
  Check,
  ChevronDown,
  Ear,
  GraduationCap,
  Layers,
  Mic2,
  Music2,
  PanelRightClose,
  PanelRightOpen,
  Volume2,
} from "lucide-react";
import type { KeyboardEvent } from "react";
import { Chip } from "../../components/Chip";
import { lessons } from "../../content/lessons";
import { personas } from "../../content/personas";
import { songDuration, songs } from "../../content/songs";
import { useApp, type MicMode } from "../../state/AppProvider";
import { useMediaDevices } from "../../audio/useDevices";
import { SongImportPanel } from "./SongImportPanel";
import { useStudioSession, type RailTab } from "./useStudioSession";

const TABS: { id: RailTab; label: string; Icon: typeof Music2 }[] = [
  { id: "songs", label: "Songs", Icon: Music2 },
  { id: "lessons", label: "Lessons", Icon: GraduationCap },
  { id: "coach", label: "Coach", Icon: Mic2 },
];

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export interface StudioRailTabsProps {
  onTabActivated?: (tab: RailTab) => void;
}

export function StudioRailTabs({ onTabActivated }: StudioRailTabsProps) {
  const { micMode, setMicMode, micDeviceId, setMicDeviceId, pitch, media, startMic } = useApp();
  const { mics, cameras, refresh: refreshDevices } = useMediaDevices();
  const {
    state,
    allSongs,
    coach,
    doneLessons,
    expandedLessonId,
    activeTab,
    metronomeOn,
    cameraAsBackground,
    includeBackingTrack,
    wake,
    selectSongById,
    selectLesson,
    toggleLessonDone,
    pickCoach,
    setActiveTab,
    setMetronomeOn,
    setCameraAsBackground,
    setIncludeBackingTrack,
    bestForSong,
  } = useStudioSession();

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    e.stopPropagation();
    const idx = TABS.findIndex((t) => t.id === activeTab);
    const nextIdx =
      e.key === "ArrowRight"
        ? (idx + 1) % TABS.length
        : (idx - 1 + TABS.length) % TABS.length;
    const nextTab = TABS[nextIdx].id;
    setActiveTab(nextTab);
    onTabActivated?.(nextTab);
    document.getElementById(`studio-tab-${nextTab}`)?.focus();
  };

  const handleMicModeChange = async (mode: MicMode) => {
    setMicMode(mode);
    if (pitch.status === "on") {
      await startMic(mode);
    }
  };

  const toggleCamera = async () => {
    if (media.cameraOn) {
      media.stopCamera();
    } else {
      await media.startCamera(media.cameraDeviceId || undefined);
      void refreshDevices();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Tablist */}
      <div
        role="tablist"
        aria-label="Studio sections"
        onKeyDown={handleTabKeyDown}
        className="grid grid-cols-3 gap-1 rounded-[var(--ss-radius-md)] bg-[var(--ss-bg)] p-1 border border-[var(--ss-border)]"
      >
        {TABS.map(({ id, label, Icon }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`studio-tab-${id}`}
              aria-label={label}
              aria-selected={selected}
              aria-controls={`studio-panel-${id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => {
                setActiveTab(id);
                onTabActivated?.(id);
              }}
              className={`inline-flex min-h-[var(--ss-tap)] items-center justify-center gap-1.5 rounded-[var(--ss-radius-sm)] px-2 text-[length:var(--ss-text-xs)] font-semibold transition-colors duration-[var(--ss-dur-fast)] cursor-pointer ${
                selected
                  ? "bg-[var(--ss-surface-active)] text-[var(--ss-text)]"
                  : "text-[var(--ss-text-muted)] hover:text-[var(--ss-text)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tabpanel content */}
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
        {activeTab === "songs" && (
          <div
            role="tabpanel"
            id="studio-panel-songs"
            aria-labelledby="studio-tab-songs"
          >
            <div
              role="radiogroup"
              aria-label="Songs"
              className="flex flex-col gap-1.5"
            >
              {allSongs.map((s) => {
                const checked = s.id === state.songId;
                const best = bestForSong(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-labelledby={`studio-song-name-${s.id}`}
                    onClick={() => selectSongById(s.id)}
                    className={`flex min-h-[var(--ss-tap)] w-full items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border px-3.5 py-2.5 text-left transition-colors duration-[var(--ss-dur-fast)] cursor-pointer ${
                      checked
                        ? "border-[var(--ss-target)] bg-[var(--ss-surface-active)] text-[var(--ss-text)]"
                        : "border-[var(--ss-border)] bg-[var(--ss-surface)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        id={`studio-song-name-${s.id}`}
                        className="truncate text-[length:var(--ss-text-sm)] font-medium"
                      >
                        {s.title}
                      </div>
                      <div className="ss-mono mt-0.5 text-[11px] text-[var(--ss-text-faint)]">
                        {s.source && s.source !== "builtin" ? `${s.source.toUpperCase()} · ` : `${s.bpm} BPM · `}
                        {formatDuration(songDuration(s))}
                      </div>
                    </div>
                    {best !== null ? (
                      <Chip tone={best >= 80 ? "hit" : "neutral"} className="ss-mono">
                        {best}%
                      </Chip>
                    ) : (
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          checked ? "bg-[var(--ss-target)]" : "bg-[var(--ss-border-strong)]"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <SongImportPanel />
          </div>
        )}

        {activeTab === "lessons" && (
          <div
            role="tabpanel"
            id="studio-panel-lessons"
            aria-labelledby="studio-tab-lessons"
            className="flex flex-col gap-2"
          >
            <div className="flex items-center justify-between px-1 text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
              <span>Figma Vocal Curriculum</span>
              <span className="ss-mono">
                {doneLessons.size}/{lessons.length} done
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Vocal lessons"
              className="flex flex-col gap-1.5"
            >
              {lessons.map((l) => {
                const selected = state.lessonId === l.id;
                const expanded = expandedLessonId === l.id;
                const done = doneLessons.has(l.id);
                const practiceSong = songs.find((s) => s.id === l.song)?.title ?? l.song;

                return (
                  <div
                    key={l.id}
                    className={`rounded-[var(--ss-radius-md)] border transition-colors duration-[var(--ss-dur-fast)] ${
                      selected
                        ? "border-[var(--ss-coach)] bg-[var(--ss-surface-active)]"
                        : "border-[var(--ss-border)] bg-[var(--ss-surface)]"
                    }`}
                  >
                    <div className="flex items-center gap-1 pr-1">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-labelledby={`studio-lesson-name-${l.id}`}
                        onClick={() => selectLesson(l)}
                        className="flex min-h-[var(--ss-tap)] min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left cursor-pointer"
                      >
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            selected ? "bg-[var(--ss-coach)]" : "bg-[var(--ss-border-strong)]"
                          }`}
                        />
                        <span
                          id={`studio-lesson-name-${l.id}`}
                          className={`flex-1 truncate text-[length:var(--ss-text-sm)] font-medium ${
                            done
                              ? "line-through text-[var(--ss-text-faint)]"
                              : "text-[var(--ss-text)]"
                          }`}
                        >
                          {l.name}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--ss-text-faint)] transition-transform duration-[var(--ss-dur-fast)] ${
                            expanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleLessonDone(l.id)}
                        aria-label={
                          done ? `Mark ${l.name} incomplete` : `Mark ${l.name} complete`
                        }
                        aria-pressed={done}
                        className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] shrink-0 items-center justify-center cursor-pointer"
                      >
                        <span
                          className={`grid h-5 w-5 place-items-center rounded-md border transition-colors duration-[var(--ss-dur-fast)] ${
                            done
                              ? "border-transparent bg-[var(--ss-hit)] text-[var(--ss-bg)]"
                              : "border-[var(--ss-border-strong)] bg-transparent"
                          }`}
                        >
                          {done && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                        </span>
                      </button>
                    </div>

                    {expanded && (
                      <div className="border-t border-[var(--ss-border)] px-3.5 pb-3.5 pt-2.5">
                        <Chip tone="coach">{l.focus}</Chip>
                        <p className="mt-2 text-[length:var(--ss-text-xs)] leading-relaxed text-[var(--ss-text-muted)]">
                          {l.description}
                        </p>
                        <ol className="mt-2.5 flex flex-col gap-1.5">
                          {l.tips.map((tip, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="ss-mono mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[var(--ss-hit)] text-[10px] font-bold text-[var(--ss-bg)]">
                                {idx + 1}
                              </span>
                              <span className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
                                {tip}
                              </span>
                            </li>
                          ))}
                        </ol>
                        <div className="mt-3 flex items-center gap-1.5 rounded-[var(--ss-radius-sm)] bg-[var(--ss-bg)]/60 px-2.5 py-1.5 text-[11px] text-[var(--ss-text-faint)]">
                          <Music2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Practice: {practiceSong}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "coach" && (
          <div
            role="tabpanel"
            id="studio-panel-coach"
            aria-labelledby="studio-tab-coach"
            className="flex flex-col gap-4"
          >
            {/* Voice changer */}
            <div>
              <div className="mb-2 text-[length:var(--ss-text-xs)] font-semibold uppercase tracking-wider text-[var(--ss-text-faint)]">
                Coach Persona
              </div>
              <div
                role="radiogroup"
                aria-label="Select vocal coach"
                className="flex flex-col gap-1.5"
              >
                {personas.map((p) => {
                  const selected = coach.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-labelledby={`studio-coach-name-${p.id}`}
                      onClick={() => pickCoach(p)}
                      className={`flex min-h-[var(--ss-tap)] items-center gap-3 rounded-[var(--ss-radius-md)] border px-3 py-2 text-left transition-colors duration-[var(--ss-dur-fast)] cursor-pointer ${
                        selected
                          ? "border-[var(--ss-border-strong)] bg-[var(--ss-surface-active)]"
                          : "border-[var(--ss-border)] bg-[var(--ss-surface)] hover:bg-[var(--ss-surface-hover)]"
                      }`}
                    >
                      <span
                        className="rounded-[var(--ss-radius-sm)] p-1"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${p.color} 18%, transparent)`,
                        }}
                      >
                        <p.Illustration size={34} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          id={`studio-coach-name-${p.id}`}
                          className="text-[length:var(--ss-text-sm)] font-medium text-[var(--ss-text)]"
                        >
                          {p.name}
                        </div>
                        <div className="truncate text-[11px] text-[var(--ss-text-faint)]">
                          {p.tagline}
                        </div>
                      </div>
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: selected ? p.color : "transparent",
                          border: selected ? "none" : "1.5px solid var(--ss-border-strong)",
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mic mode (Headphones vs Speakers) */}
            <div>
              <div className="mb-2 text-[length:var(--ss-text-xs)] font-semibold uppercase tracking-wider text-[var(--ss-text-faint)]">
                Audio Monitoring
              </div>
              <div
                role="radiogroup"
                aria-label="Microphone mode"
                className="grid grid-cols-2 gap-1 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg)] p-1"
              >
                {(["headphones", "speakers"] as const).map((mode) => {
                  const checked = micMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      aria-label={mode}
                      onClick={() => handleMicModeChange(mode)}
                      className={`min-h-[var(--ss-tap)] rounded-[var(--ss-radius-sm)] px-2 text-[length:var(--ss-text-xs)] font-medium capitalize transition-colors duration-[var(--ss-dur-fast)] cursor-pointer ${
                        checked
                          ? "bg-[var(--ss-surface-active)] text-[var(--ss-text)]"
                          : "text-[var(--ss-text-muted)] hover:text-[var(--ss-text)]"
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Camera + Stage Background + Wake Word + Metronome */}
            <div className="flex flex-col gap-2">
              <div className="text-[length:var(--ss-text-xs)] font-semibold uppercase tracking-wider text-[var(--ss-text-faint)]">
                Stage & Voice Tools
              </div>

              <button
                type="button"
                onClick={toggleCamera}
                aria-pressed={media.cameraOn}
                className="flex min-h-[var(--ss-tap)] items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-left hover:bg-[var(--ss-surface-hover)] transition-colors duration-[var(--ss-dur-fast)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-[length:var(--ss-text-sm)] text-[var(--ss-text)]">
                  {media.cameraOn ? (
                    <Camera className="h-4 w-4 text-[var(--ss-target)]" />
                  ) : (
                    <CameraOff className="h-4 w-4 text-[var(--ss-text-muted)]" />
                  )}
                  Camera
                </span>
                <Chip tone={media.cameraOn ? "target" : "neutral"}>
                  {media.cameraOn ? "On" : "Off"}
                </Chip>
              </button>

              {media.cameraOn && (
                <div className="overflow-hidden rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-black aspect-video">
                  <video
                    ref={media.setVideoEl}
                    muted
                    playsInline
                    className="h-full w-full -scale-x-100 object-cover"
                  />
                </div>
              )}

              {mics.length > 1 && (
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-[var(--ss-text-faint)]">Microphone</span>
                  <select
                    value={micDeviceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setMicDeviceId(nextId);
                      if (pitch.status === "on") void startMic(undefined, nextId);
                    }}
                    className="min-h-[38px] rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 text-[length:var(--ss-text-xs)] text-[var(--ss-text)]"
                  >
                    <option value="">System default mic</option>
                    {mics.map((m) => (
                      <option key={m.deviceId} value={m.deviceId}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {cameras.length > 1 && (
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-[var(--ss-text-faint)]">Camera device</span>
                  <select
                    value={media.cameraDeviceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      media.setCameraDeviceId(nextId);
                      if (media.cameraOn) void media.startCamera(nextId);
                    }}
                    className="min-h-[38px] rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 text-[length:var(--ss-text-xs)] text-[var(--ss-text)]"
                  >
                    <option value="">System default camera</option>
                    {cameras.map((c) => (
                      <option key={c.deviceId} value={c.deviceId}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                type="button"
                disabled={!media.cameraOn}
                onClick={() => setCameraAsBackground((b) => !b)}
                aria-pressed={cameraAsBackground && media.cameraOn}
                className="flex min-h-[var(--ss-tap)] items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-left hover:bg-[var(--ss-surface-hover)] disabled:opacity-45 disabled:pointer-events-none transition-colors duration-[var(--ss-dur-fast)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-[length:var(--ss-text-sm)] text-[var(--ss-text)]">
                  <Layers className="h-4 w-4 text-[var(--ss-text-muted)]" />
                  Stage camera backdrop
                </span>
                <Chip tone={cameraAsBackground && media.cameraOn ? "target" : "neutral"}>
                  {cameraAsBackground && media.cameraOn ? "On" : "Off"}
                </Chip>
              </button>

              {wake.supported && (
                <button
                  type="button"
                  onClick={() => (wake.listening ? wake.stop() : wake.start())}
                  aria-pressed={wake.listening}
                  className="flex min-h-[var(--ss-tap)] items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-left hover:bg-[var(--ss-surface-hover)] transition-colors duration-[var(--ss-dur-fast)] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-[length:var(--ss-text-sm)] text-[var(--ss-text)]">
                    <Ear className="h-4 w-4 text-[var(--ss-coach)]" />
                    Say &ldquo;Hey Coach&rdquo;
                  </span>
                  <Chip tone={wake.listening ? "coach" : "neutral"}>
                    {wake.listening ? "Listening" : "Off"}
                  </Chip>
                </button>
              )}

              {wake.listening && wake.heard && (
                <p className="truncate px-1 text-[11px] italic text-[var(--ss-text-faint)]">
                  Heard: &ldquo;{wake.heard}&rdquo;
                </p>
              )}
              {wake.error && (
                <p className="px-1 text-[11px] text-[var(--ss-miss)]">{wake.error}</p>
              )}

              <button
                type="button"
                onClick={() => setIncludeBackingTrack((b) => !b)}
                aria-pressed={includeBackingTrack}
                className="flex min-h-[var(--ss-tap)] items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-left hover:bg-[var(--ss-surface-hover)] transition-colors duration-[var(--ss-dur-fast)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-[length:var(--ss-text-sm)] text-[var(--ss-text)]">
                  <Music2 className="h-4 w-4 text-[var(--ss-text-muted)]" />
                  Record backing music
                </span>
                <Chip tone={includeBackingTrack ? "hit" : "neutral"}>
                  {includeBackingTrack ? "On" : "Vocals only"}
                </Chip>
              </button>

              <button
                type="button"
                onClick={() => setMetronomeOn((m) => !m)}
                aria-pressed={metronomeOn}
                className="flex min-h-[var(--ss-tap)] items-center justify-between gap-3 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-left hover:bg-[var(--ss-surface-hover)] transition-colors duration-[var(--ss-dur-fast)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-[length:var(--ss-text-sm)] text-[var(--ss-text)]">
                  <Volume2 className="h-4 w-4 text-[var(--ss-text-muted)]" />
                  Count-in click
                </span>
                <Chip tone={metronomeOn ? "hit" : "neutral"}>
                  {metronomeOn ? "On" : "Muted"}
                </Chip>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function StudioRail() {
  const {
    activeTab,
    railCollapsed,
    setActiveTab,
    setRailCollapsed,
  } = useStudioSession();

  if (railCollapsed) {
    return (
      <aside
        aria-label="Studio tools collapsed"
        className="hidden lg:flex w-14 shrink-0 flex-col items-center gap-2 rounded-[var(--ss-radius-lg)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-1.5"
      >
        <button
          type="button"
          onClick={() => setRailCollapsed(false)}
          aria-label="Expand studio rail"
          className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center rounded-[var(--ss-radius-md)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] cursor-pointer"
        >
          <PanelRightOpen className="h-5 w-5" />
        </button>

        <div className="h-px w-8 bg-[var(--ss-border)]" />

        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-label={`Open ${label} tab`}
            onClick={() => {
              setActiveTab(id);
              setRailCollapsed(false);
            }}
            className={`inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center rounded-[var(--ss-radius-md)] transition-colors duration-[var(--ss-dur-fast)] cursor-pointer ${
              activeTab === id
                ? "bg-[var(--ss-surface-active)] text-[var(--ss-text)]"
                : "text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)]"
            }`}
          >
            <Icon className="h-5 w-5" />
          </button>
        ))}
      </aside>
    );
  }

  return (
    <aside
      aria-label="Studio tools"
      className="hidden lg:flex w-80 shrink-0 flex-col rounded-[var(--ss-radius-lg)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[length:var(--ss-text-xs)] font-semibold uppercase tracking-wider text-[var(--ss-text-muted)]">
          Studio Deck
        </span>
        <button
          type="button"
          onClick={() => setRailCollapsed(true)}
          aria-label="Collapse studio rail"
          className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] -mr-2 -my-2 items-center justify-center rounded-[var(--ss-radius-md)] text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] cursor-pointer"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      <StudioRailTabs />
    </aside>
  );
}
