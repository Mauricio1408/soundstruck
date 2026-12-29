import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import confetti from "canvas-confetti";
import { createScorer, type Verdict } from "../../audio/scoring";
import { useWakeWord } from "../../audio/useWakeWord";
import { figma, lessons, type Lesson } from "../../content/lessons";
import { personas, speakAs, type Persona } from "../../content/personas";
import { getTimedNotes, noteAtTime, noteToFreq, songDuration, type Song } from "../../content/songs";
import { useApp } from "../../state/AppProvider";
import { bestScore, currentStreak, type SessionRecord } from "../../state/history";
import {
  createInitialSessionState,
  sessionReducer,
  type SessionState,
} from "../../state/session";

export type RailTab = "songs" | "lessons" | "coach";

export interface LiveFeedback {
  verdict: Verdict;
  cents: number | null;
  noteIndex: number;
}

const HIT_LINES = ["Locked in!", "Right on center!", "Clean tone — hold it!"];
const WAKE_REPLIES = [
  "I'm listening! Ready when you are.",
  "Right here — let's hit this phrase.",
  "All ears! Press play when you're ready.",
];

function verdictToTint(v: Verdict): string {
  switch (v) {
    case "hit":
      return "var(--ss-hit)";
    case "close":
      return "var(--ss-close)";
    case "miss":
      return "var(--ss-miss)";
    default:
      return "var(--ss-coach)";
  }
}

export interface StudioSessionContextValue {
  state: SessionState;
  song: Song;
  allSongs: Song[];
  songIndex: number;
  duration: number;
  activeNoteIndex: number;
  activeNoteName: string;
  targetFreq: number;
  countValue: number | null;
  coach: Persona;
  coachBubble: string;
  wordVerdicts: Record<number, Verdict>;
  history: SessionRecord[];
  streak: number;
  doneLessons: Set<number>;
  expandedLessonId: number | null;
  activeTab: RailTab;
  railCollapsed: boolean;
  sheetExpanded: boolean;
  shortcutsOpen: boolean;
  metronomeOn: boolean;
  cameraAsBackground: boolean;
  includeBackingTrack: boolean;
  lyricOffsetSec: number;
  recSeconds: number;
  wake: ReturnType<typeof useWakeWord>;
  // High-frequency refs (zero React re-renders per frame)
  elapsedRef: MutableRefObject<number>;
  liveFeedbackRef: MutableRefObject<LiveFeedback>;
  blobTintRef: MutableRefObject<string>;
  // Actions
  selectSongById: (songId: string) => void;
  importAndSelectSong: (song: Song) => void;
  stepSong: (delta: -1 | 1) => void;
  selectLesson: (lesson: Lesson) => void;
  toggleLessonDone: (lessonId: number) => void;
  togglePlay: () => void;
  stopSession: () => void;
  seekTo: (seconds: number) => void;
  pickCoach: (persona: Persona) => void;
  toggleRecord: () => void;
  nudgeLyricOffset: (deltaSec: number) => void;
  setActiveTab: (tab: RailTab) => void;
  setRailCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  setSheetExpanded: (expanded: boolean | ((prev: boolean) => boolean)) => void;
  setShortcutsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setMetronomeOn: (on: boolean | ((prev: boolean) => boolean)) => void;
  setCameraAsBackground: (on: boolean | ((prev: boolean) => boolean)) => void;
  setIncludeBackingTrack: (on: boolean | ((prev: boolean) => boolean)) => void;
  bestForSong: (songId: string) => number | null;
}

const StudioSessionContext = createContext<StudioSessionContextValue | null>(null);

export function StudioSessionProvider({ children }: { children: ReactNode }) {
  const {
    owner,
    coach: appCoach,
    coachId,
    setCoachId,
    pitch,
    media,
    startMic,
    history,
    recordSession,
    doneLessons,
    toggleLessonDone,
    allSongs,
    addCustomSong,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const routeState = (location.state as { songId?: string; lessonId?: number } | null) ?? null;
  const initialSongParam = searchParams.get("song") ?? routeState?.songId ?? allSongs[0].id;
  const initialLessonParam = routeState?.lessonId ?? null;

  const [state, dispatch] = useReducer(
    sessionReducer,
    undefined,
    () => createInitialSessionState(initialSongParam, initialLessonParam),
  );

  const coach = appCoach ?? personas[0];
  const songIndex = useMemo(
    () => Math.max(0, allSongs.findIndex((s) => s.id === state.songId)),
    [allSongs, state.songId],
  );
  const song = allSongs[songIndex] ?? allSongs[0];
  const duration = useMemo(() => songDuration(song), [song]);
  const { index: activeNoteIndex, note: activeNote } = useMemo(
    () => noteAtTime(song, state.elapsed),
    [song, state.elapsed],
  );
  const targetFreq = useMemo(() => noteToFreq(activeNote.note), [activeNote.note]);

  const [countValue, setCountValue] = useState<number | null>(null);
  const [coachBubble, setCoachBubble] = useState("Pick a song and press play.");
  const [wordVerdicts, setWordVerdicts] = useState<Record<number, Verdict>>({});
  const [expandedLessonId, setExpandedLessonId] = useState<number | null>(lessons[0]?.id ?? null);
  const [activeTab, setActiveTab] = useState<RailTab>("songs");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [cameraAsBackground, setCameraAsBackground] = useState(false);
  const [includeBackingTrack, setIncludeBackingTrack] = useState(true);
  const [lyricOffsetSec, setLyricOffsetSec] = useState(0);
  const [recSeconds, setRecSeconds] = useState(0);

  const {
    unlockAudio,
    playMelody,
    stopMelody,
    getSongTime,
    playClick,
    startRecording,
    stopRecording,
    stopCamera,
  } = media;
  const { frameRef } = pitch;

  const mountedRef = useRef<boolean>(true);
  const elapsedRef = useRef<number>(0);
  const fallbackStartWallRef = useRef<number>(0);
  const fallbackStartOffsetRef = useRef<number>(0);
  const liveFeedbackRef = useRef<LiveFeedback>({ verdict: "silent", cents: null, noteIndex: 0 });
  const blobTintRef = useRef<string>("var(--ss-coach)");
  const scorerRef = useRef<ReturnType<typeof createScorer> | null>(null);
  const noteTalliesRef = useRef<Record<number, { hits: number; voiced: number }>>({});
  const prevNoteRef = useRef<number>(-1);
  const lastBubbleAtRef = useRef<number>(0);
  const highNoteWarnedRef = useRef<Set<number>>(new Set());
  const recordedThisTakeRef = useRef<boolean>(false);

  const pitchStatusRef = useRef(pitch.status);
  pitchStatusRef.current = pitch.status;
  const mediaRecordingRef = useRef(media.recording);
  mediaRecordingRef.current = media.recording;
  if (media.recording) {
    recordedThisTakeRef.current = true;
  }
  const mediaRecordedUrlRef = useRef(media.recordedUrl);
  mediaRecordedUrlRef.current = media.recordedUrl;
  const mediaCameraOnRef = useRef(media.cameraOn);
  mediaCameraOnRef.current = media.cameraOn;
  const metronomeOnRef = useRef(metronomeOn);
  metronomeOnRef.current = metronomeOn;
  const includeBackingRef = useRef(includeBackingTrack);
  includeBackingRef.current = includeBackingTrack;
  const lessonIdRef = useRef(state.lessonId);
  lessonIdRef.current = state.lessonId;
  const coachIdRef = useRef(coachId ?? coach.id);
  coachIdRef.current = coachId ?? coach.id;
  const stopMelodyRef = useRef(stopMelody);
  stopMelodyRef.current = stopMelody;
  const stopCameraRef = useRef(stopCamera);
  stopCameraRef.current = stopCamera;
  const stopRecordingRef = useRef(stopRecording);
  stopRecordingRef.current = stopRecording;

  const streak = useMemo(() => currentStreak(history), [history]);

  const resetScorer = useCallback(
    (targetSong: Song) => {
      scorerRef.current = createScorer(targetSong);
      noteTalliesRef.current = {};
      prevNoteRef.current = -1;
      highNoteWarnedRef.current.clear();
      liveFeedbackRef.current = { verdict: "silent", cents: null, noteIndex: 0 };
      blobTintRef.current = "var(--ss-coach)";
      recordedThisTakeRef.current = mediaRecordingRef.current;
      setWordVerdicts({});
    },
    [],
  );

  // Recording clock (1Hz state tick only while recording)
  useEffect(() => {
    if (!media.recording || !media.recStartTime) {
      setRecSeconds(0);
      return;
    }
    const update = () => {
      const next = Math.max(0, Math.floor((Date.now() - media.recStartTime!) / 1000));
      setRecSeconds((prev) => (prev === next ? prev : next));
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [media.recording, media.recStartTime]);

  // Wake word ("Hey Coach")
  const handleWake = useCallback(() => {
    const line = WAKE_REPLIES[Math.floor(Math.random() * WAKE_REPLIES.length)];
    setCoachBubble(line);
    if (state.phase !== "singing") {
      speakAs(coach, line);
    }
  }, [coach, state.phase]);

  const wake = useWakeWord(handleWake);

  // 3-2-1 Count-in effect
  useEffect(() => {
    if (state.phase !== "countdown") {
      setCountValue(null);
      return;
    }
    const stepMs = Math.round(Math.max(550, Math.min(880, (60 / (song.bpm || 110)) * 1000)));
    let current = 3;
    setCountValue(3);
    if (metronomeOnRef.current) playClick(true);

    const id = setInterval(() => {
      current -= 1;
      if (current > 0) {
        setCountValue(current);
        if (metronomeOnRef.current) playClick(false);
      } else {
        clearInterval(id);
        setCountValue(null);
        if (!scorerRef.current || elapsedRef.current <= 0.01) {
          resetScorer(song);
        }
        playMelody(song, elapsedRef.current);
        dispatch({ type: "COUNTDOWN_DONE" });
      }
    }, stepMs);

    return () => clearInterval(id);
  }, [state.phase, song, playClick, playMelody, resetScorer]);

  // Singing loop: rAF drives elapsedRef, scorer, CentsNeedle, and VoiceBlob tint without 60fps setState
  useEffect(() => {
    if (state.phase !== "singing") {
      liveFeedbackRef.current = {
        verdict: "silent",
        cents: null,
        noteIndex: noteAtTime(song, elapsedRef.current).index,
      };
      blobTintRef.current = "var(--ss-coach)";
      return;
    }

    if (!scorerRef.current) {
      resetScorer(song);
    }

    const timed = getTimedNotes(song);
    const startWall = performance.now();
    fallbackStartWallRef.current = startWall;
    fallbackStartOffsetRef.current = elapsedRef.current;
    let lastUiTick = startWall;
    let raf = 0;
    let finished = false;

    const finalizeNote = (idx: number) => {
      if (idx < 0) return;
      const tally = noteTalliesRef.current[idx];
      let finalVerdict: Verdict = "silent";
      if (tally && tally.voiced > 0) {
        const ratio = tally.hits / tally.voiced;
        if (ratio >= 0.7) finalVerdict = "hit";
        else if (ratio >= 0.35) finalVerdict = "close";
        else finalVerdict = "miss";
      }
      setWordVerdicts((prev) =>
        prev[idx] === finalVerdict ? prev : { ...prev, [idx]: finalVerdict },
      );
    };

    const frameLoop = (now: number) => {
      if (finished) return;
      const audioTime = getSongTime();
      const t =
        audioTime !== null
          ? audioTime
          : fallbackStartOffsetRef.current + (now - fallbackStartWallRef.current) / 1000;
      elapsedRef.current = Math.min(duration, Math.max(0, t));

      const scorer = scorerRef.current!;
      const micActive = pitchStatusRef.current === "on";
      const frame = micActive ? frameRef.current : { hz: 0, clarity: 0, rms: 0 };
      const pushed = scorer.push(elapsedRef.current, frame.hz, frame.clarity);

      liveFeedbackRef.current = {
        verdict: pushed.verdict,
        cents: pushed.cents,
        noteIndex: pushed.index,
      };
      blobTintRef.current = verdictToTint(pushed.verdict);

      if (pushed.index >= 0) {
        const prevIdx = prevNoteRef.current;
        if (prevIdx !== -1 && pushed.index !== prevIdx) {
          finalizeNote(prevIdx);
        }
        prevNoteRef.current = pushed.index;

        if (pushed.verdict !== "silent") {
          const entry = noteTalliesRef.current[pushed.index] ?? { hits: 0, voiced: 0 };
          entry.voiced += 1;
          if (pushed.verdict === "hit") entry.hits += 1;
          else if (pushed.verdict === "close") entry.hits += 0.5;
          noteTalliesRef.current[pushed.index] = entry;
        }

        // Throttled coach bubble: at most once every 4s
        if (now - lastBubbleAtRef.current >= 4000) {
          const nextNote = timed[pushed.index + 1];
          const currNote = timed[pushed.index];
          let nextLine: string | null = null;

          if (
            nextNote &&
            currNote &&
            !highNoteWarnedRef.current.has(pushed.index + 1) &&
            noteToFreq(nextNote.note) / Math.max(1, noteToFreq(currNote.note)) > 1.24
          ) {
            highNoteWarnedRef.current.add(pushed.index + 1);
            nextLine = "Breathe, then hit the high note";
          } else if (pushed.verdict === "hit") {
            nextLine = HIT_LINES[pushed.index % HIT_LINES.length];
          } else if (pushed.cents !== null && pushed.cents < -25) {
            nextLine = "Up a touch";
          } else if (pushed.cents !== null && pushed.cents > 25) {
            nextLine = "Ease down a touch";
          }

          if (nextLine) {
            lastBubbleAtRef.current = now;
            setCoachBubble(nextLine);
          }
        }
      }

      if (t >= duration) {
        finished = true;
        if (prevNoteRef.current >= 0) finalizeNote(prevNoteRef.current);
        stopMelody();
        dispatch({ type: "FINISH" });

        const result = scorer.result();
        const saved = recordSession({
          songId: song.id,
          lessonId: lessonIdRef.current ?? undefined,
          coachId: coachIdRef.current,
          score: result.score,
          coverage: result.coverage,
          tendencyCents: result.tendencyCents,
          noteAccuracy: result.notes.map((n) => n.accuracy),
        });

        if (result.score >= 80) {
          confetti({
            particleCount: 68,
            spread: 78,
            origin: { y: 0.55 },
            colors: [figma.red, figma.orange, figma.purple, figma.blue, figma.green],
            disableForReducedMotion: true,
          });
        }

        const goResults = (recordedUrl: string | null) => {
          if (!mountedRef.current) return;
          navigate(`/results/${saved.id}`, { state: { session: saved, owner, recordedUrl } });
        };

        if (mediaRecordingRef.current) {
          void stopRecording().then((url) => goResults(url));
        } else {
          goResults(recordedThisTakeRef.current ? mediaRecordedUrlRef.current : null);
        }
        return;
      }

      if (now - lastUiTick >= 90) {
        lastUiTick = now;
        dispatch({ type: "TICK", elapsed: elapsedRef.current });
      }

      raf = requestAnimationFrame(frameLoop);
    };

    raf = requestAnimationFrame(frameLoop);
    return () => cancelAnimationFrame(raf);
  }, [
    state.phase,
    song,
    duration,
    frameRef,
    getSongTime,
    stopMelody,
    stopRecording,
    recordSession,
    owner,
    navigate,
    resetScorer,
  ]);

  // Stop audio, camera, and active recording cleanly on Studio unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopMelodyRef.current();
      stopCameraRef.current();
      if (mediaRecordingRef.current) {
        void stopRecordingRef.current();
      }
      if (typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  const selectSongById = useCallback(
    (songId: string) => {
      stopMelody();
      window.speechSynthesis?.cancel();
      elapsedRef.current = 0;
      setLyricOffsetSec(0);
      const target = allSongs.find((s) => s.id === songId) ?? allSongs[0];
      resetScorer(target);
      dispatch({ type: "SELECT_SONG", songId: target.id });
      setCoachBubble(`"${target.title}" ready. Press play!`);
    },
    [allSongs, stopMelody, resetScorer],
  );

  const importAndSelectSong = useCallback(
    (newSong: Song) => {
      stopMelody();
      window.speechSynthesis?.cancel();
      elapsedRef.current = 0;
      setLyricOffsetSec(0);
      addCustomSong(newSong);
      resetScorer(newSong);
      dispatch({ type: "SELECT_SONG", songId: newSong.id });
      setCoachBubble(`"${newSong.title}" loaded. Press play!`);
    },
    [addCustomSong, stopMelody, resetScorer],
  );

  const stepSong = useCallback(
    (delta: -1 | 1) => {
      const nextIdx = (songIndex + delta + allSongs.length) % allSongs.length;
      selectSongById(allSongs[nextIdx].id);
    },
    [allSongs, songIndex, selectSongById],
  );

  const selectLesson = useCallback(
    (lesson: Lesson) => {
      setExpandedLessonId((prev) => (prev === lesson.id ? null : lesson.id));
      stopMelody();
      elapsedRef.current = 0;
      const target = allSongs.find((s) => s.id === lesson.song) ?? song;
      resetScorer(target);
      dispatch({ type: "SELECT_LESSON", lessonId: lesson.id, songId: target.id });
      setCoachBubble(`${lesson.focus}: ${lesson.tips[0]}`);
      speakAs(coach, `Let's practice ${lesson.focus}. ${lesson.tips[0]}`);
    },
    [allSongs, coach, stopMelody, resetScorer, song],
  );

  const togglePlay = useCallback(() => {
    if (state.phase === "singing" || state.phase === "countdown") {
      stopMelody();
      window.speechSynthesis?.cancel();
      dispatch({ type: "TICK", elapsed: elapsedRef.current });
      dispatch({ type: "PAUSE" });
      setCoachBubble("Paused — take a breath.");
      return;
    }

    unlockAudio();

    if (elapsedRef.current >= duration - 0.05 || state.phase === "review") {
      elapsedRef.current = 0;
      resetScorer(song);
    }

    // Singing without a mic would silently score 0, so open it during the count-in.
    if (pitchStatusRef.current === "off") void startMic();

    lastBubbleAtRef.current = performance.now();
    setCoachBubble("Count in — breathe low…");
    dispatch({ type: "PLAY" });
  }, [state.phase, duration, stopMelody, unlockAudio, resetScorer, song, startMic]);

  const stopSession = useCallback(() => {
    stopMelody();
    window.speechSynthesis?.cancel();
    elapsedRef.current = 0;
    resetScorer(song);
    dispatch({ type: "STOP" });
    setCoachBubble("Stopped. Ready from the top.");
  }, [stopMelody, resetScorer, song]);

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(duration, seconds));
      elapsedRef.current = clamped;
      fallbackStartOffsetRef.current = clamped;
      fallbackStartWallRef.current = performance.now();
      prevNoteRef.current = -1;
      if (state.phase === "singing") {
        playMelody(song, clamped);
      }
      dispatch({ type: "TICK", elapsed: clamped });
    },
    [duration, playMelody, song, state.phase],
  );

  const pickCoach = useCallback(
    (persona: Persona) => {
      setCoachId(persona.id);
      const line = `Hi, I'm ${persona.name}! Let's sing ${song.title}.`;
      setCoachBubble(line);
      if (state.phase !== "singing") {
        speakAs(persona, line);
      }
    },
    [setCoachId, song.title, state.phase],
  );

  const toggleRecord = useCallback(async () => {
    if (mediaRecordingRef.current) {
      await stopRecording();
      return;
    }
    if (pitchStatusRef.current !== "on" && !mediaCameraOnRef.current) {
      const ok = await startMic();
      if (!ok) return;
    }
    recordedThisTakeRef.current = true;
    startRecording({ includeBackingTrack: includeBackingRef.current });
  }, [startRecording, stopRecording, startMic]);

  const nudgeLyricOffset = useCallback((deltaSec: number) => {
    setLyricOffsetSec((prev) => Number((prev + deltaSec).toFixed(2)));
  }, []);

  const bestForSong = useCallback(
    (songId: string) => bestScore(history, songId),
    [history],
  );

  const value = useMemo<StudioSessionContextValue>(
    () => ({
      state,
      song,
      allSongs,
      songIndex,
      duration,
      activeNoteIndex,
      activeNoteName: activeNote.note,
      targetFreq,
      countValue,
      coach,
      coachBubble,
      wordVerdicts,
      history,
      streak,
      doneLessons,
      expandedLessonId,
      activeTab,
      railCollapsed,
      sheetExpanded,
      shortcutsOpen,
      metronomeOn,
      cameraAsBackground,
      includeBackingTrack,
      lyricOffsetSec,
      recSeconds,
      wake,
      elapsedRef,
      liveFeedbackRef,
      blobTintRef,
      selectSongById,
      importAndSelectSong,
      stepSong,
      selectLesson,
      toggleLessonDone,
      togglePlay,
      stopSession,
      seekTo,
      pickCoach,
      toggleRecord,
      nudgeLyricOffset,
      setActiveTab,
      setRailCollapsed,
      setSheetExpanded,
      setShortcutsOpen,
      setMetronomeOn,
      setCameraAsBackground,
      setIncludeBackingTrack,
      bestForSong,
    }),
    [
      state,
      song,
      allSongs,
      songIndex,
      duration,
      activeNoteIndex,
      activeNote.note,
      targetFreq,
      countValue,
      coach,
      coachBubble,
      wordVerdicts,
      history,
      streak,
      doneLessons,
      expandedLessonId,
      activeTab,
      railCollapsed,
      sheetExpanded,
      shortcutsOpen,
      metronomeOn,
      cameraAsBackground,
      includeBackingTrack,
      lyricOffsetSec,
      recSeconds,
      wake,
      selectSongById,
      importAndSelectSong,
      stepSong,
      selectLesson,
      toggleLessonDone,
      togglePlay,
      stopSession,
      seekTo,
      pickCoach,
      toggleRecord,
      nudgeLyricOffset,
      bestForSong,
    ],
  );

  return createElement(StudioSessionContext.Provider, { value }, children);
}

export function useStudioSession(): StudioSessionContextValue {
  const ctx = useContext(StudioSessionContext);
  if (!ctx) throw new Error("useStudioSession must be used inside StudioSessionProvider");
  return ctx;
}
