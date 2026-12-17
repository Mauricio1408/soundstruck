import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePitch } from "../audio/usePitch";
import { useMedia } from "../audio/useMedia";
import { loadVoices, personas, type Persona } from "../content/personas";
import { songs as builtinSongs, type Song } from "../content/songs";
import { useAuth } from "./AuthProvider";
import { loadHistory, saveSession, type SessionRecord } from "./history";
import {
  fetchDoneLessons,
  fetchUserProfile,
  mergeLocalSessionsToCloud,
  saveDoneLessons,
  saveUserSession,
  upsertUserProfile,
} from "./userRepository";

export const COACH_STORAGE_KEY = "soundstruck:coach";
export const MIC_MODE_STORAGE_KEY = "soundstruck:micMode";
export const DONE_LESSONS_KEY = "soundstruck:lessons:done";

export type MicMode = "headphones" | "speakers";

export interface AppContextValue {
  coachId: string | null;
  coach: Persona | null;
  setCoachId: (id: string | null) => void;
  micMode: MicMode;
  setMicMode: (mode: MicMode) => void;
  micDeviceId: string;
  setMicDeviceId: (id: string) => void;
  startMic: (modeOverride?: MicMode, deviceOverride?: string) => Promise<boolean>;
  pitch: ReturnType<typeof usePitch>;
  media: ReturnType<typeof useMedia>;
  history: SessionRecord[];
  recordSession: (
    rec: Omit<SessionRecord, "id" | "at"> & Partial<Pick<SessionRecord, "id" | "at">>,
  ) => SessionRecord;
  doneLessons: Set<number>;
  toggleLessonDone: (lessonId: number) => void;
  allSongs: Song[];
  addCustomSong: (song: Song) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readStoredCoach(): string | null {
  try {
    const raw = localStorage.getItem(COACH_STORAGE_KEY);
    if (raw && personas.some((p) => p.id === raw)) return raw;
    return null;
  } catch {
    return null;
  }
}

function readStoredMicMode(): MicMode {
  try {
    const raw = localStorage.getItem(MIC_MODE_STORAGE_KEY);
    return raw === "speakers" ? "speakers" : "headphones";
  } catch {
    return "headphones";
  }
}

function readStoredDoneLessons(): Set<number> {
  try {
    const raw = localStorage.getItem(DONE_LESSONS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is number => typeof x === "number"));
  } catch {
    return new Set();
  }
}

function AppProviderInner({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [coachId, setCoachIdState] = useState<string | null>(readStoredCoach);
  const [micMode, setMicModeState] = useState<MicMode>(readStoredMicMode);
  const [micDeviceId, setMicDeviceId] = useState<string>("");
  const [history, setHistory] = useState<SessionRecord[]>(() => loadHistory());
  const [doneLessons, setDoneLessons] = useState<Set<number>>(readStoredDoneLessons);
  const [customSongs, setCustomSongs] = useState<Song[]>([]);

  const pitch = usePitch();
  const media = useMedia(pitch.stream);

  useEffect(() => {
    loadVoices();
  }, []);

  // Hydrate & merge user data from Firestore when signed in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const uid = user.uid;

    void (async () => {
      try {
        const [profile, mergedSessions, cloudLessons] = await Promise.all([
          fetchUserProfile(uid),
          mergeLocalSessionsToCloud(uid),
          fetchDoneLessons(uid),
        ]);
        if (cancelled) return;
        if (profile?.coachId && personas.some((p) => p.id === profile.coachId)) {
          setCoachIdState(profile.coachId);
          try {
            localStorage.setItem(COACH_STORAGE_KEY, profile.coachId);
          } catch {
            /* ignore */
          }
        }
        if (profile?.micMode) {
          setMicModeState(profile.micMode);
          try {
            localStorage.setItem(MIC_MODE_STORAGE_KEY, profile.micMode);
          } catch {
            /* ignore */
          }
        }
        setHistory(mergedSessions);
        if (cloudLessons.length > 0) {
          setDoneLessons((prev) => {
            const next = new Set([...prev, ...cloudLessons]);
            try {
              localStorage.setItem(DONE_LESSONS_KEY, JSON.stringify([...next]));
            } catch {
              /* ignore */
            }
            return next;
          });
        }
      } catch {
        /* offline or rules pending: keep local state */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const setCoachId = useCallback(
    (id: string | null) => {
      setCoachIdState(id);
      try {
        if (id) localStorage.setItem(COACH_STORAGE_KEY, id);
        else localStorage.removeItem(COACH_STORAGE_KEY);
      } catch {
        /* storage unavailable */
      }
      if (user) {
        void upsertUserProfile(user.uid, { coachId: id }).catch(() => {});
      }
    },
    [user],
  );

  const setMicMode = useCallback(
    (mode: MicMode) => {
      setMicModeState(mode);
      try {
        localStorage.setItem(MIC_MODE_STORAGE_KEY, mode);
      } catch {
        /* storage unavailable */
      }
      if (user) {
        void upsertUserProfile(user.uid, { micMode: mode }).catch(() => {});
      }
    },
    [user],
  );

  const startPitch = pitch.start;
  const startMic = useCallback(
    (modeOverride?: MicMode, deviceOverride?: string) => {
      const mode = modeOverride ?? micMode;
      const devId = deviceOverride !== undefined ? deviceOverride : micDeviceId;
      return startPitch({
        echoCancellation: mode === "speakers",
        deviceId: devId || undefined,
      });
    },
    [micMode, micDeviceId, startPitch],
  );

  const recordSession = useCallback(
    (rec: Omit<SessionRecord, "id" | "at"> & Partial<Pick<SessionRecord, "id" | "at">>) => {
      const saved = saveSession(rec);
      setHistory((prev) => [saved, ...prev.filter((s) => s.id !== saved.id)].slice(0, 100));
      if (user) {
        void saveUserSession(user.uid, saved).catch(() => {});
      }
      return saved;
    },
    [user],
  );

  const toggleLessonDone = useCallback(
    (lessonId: number) => {
      setDoneLessons((prev) => {
        const next = new Set(prev);
        if (next.has(lessonId)) next.delete(lessonId);
        else next.add(lessonId);
        const arr = [...next];
        try {
          localStorage.setItem(DONE_LESSONS_KEY, JSON.stringify(arr));
        } catch {
          /* ignore quota */
        }
        if (user) {
          void saveDoneLessons(user.uid, arr).catch(() => {});
        }
        return next;
      });
    },
    [user],
  );

  const addCustomSong = useCallback((song: Song) => {
    setCustomSongs((prev) => [song, ...prev.filter((s) => s.id !== song.id)]);
  }, []);

  const allSongs = useMemo(() => [...customSongs, ...builtinSongs], [customSongs]);

  const coach = useMemo(
    () => (coachId ? (personas.find((p) => p.id === coachId) ?? null) : null),
    [coachId],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      coachId,
      coach,
      setCoachId,
      micMode,
      setMicMode,
      micDeviceId,
      setMicDeviceId,
      startMic,
      pitch,
      media,
      history,
      recordSession,
      doneLessons,
      toggleLessonDone,
      allSongs,
      addCustomSong,
    }),
    [
      coachId,
      coach,
      setCoachId,
      micMode,
      setMicMode,
      micDeviceId,
      startMic,
      pitch,
      media,
      history,
      recordSession,
      doneLessons,
      toggleLessonDone,
      allSongs,
      addCustomSong,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const existing = useContext(AppContext);
  if (existing) return <>{children}</>;
  return <AppProviderInner>{children}</AppProviderInner>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within an AppProvider");
  return ctx;
}
