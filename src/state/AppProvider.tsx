import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePitch } from "../audio/usePitch";
import { useMedia } from "../audio/useMedia";
import { loadVoices, personas, type Persona } from "../content/personas";
import { songs as builtinSongs, type Song } from "../content/songs";
import { useAuth } from "./AuthProvider";
import { newestFirst, newSession, type SessionRecord } from "./history";
import {
  claimGuestData,
  onLocalChange,
  readLocal,
  syncStateOf,
  updateLocal,
  type MicMode,
  type Owner,
  type SyncState,
} from "./localData";
import {
  fetchDoneLessons,
  fetchUserProfile,
  fetchUserSessions,
  uploadLesson,
  uploadSession,
  uploadSetting,
  uploadUnsaved,
} from "./userRepository";

export type { MicMode };

export interface AppContextValue {
  /** Whose data this is: an account's uid, or null for a guest. */
  owner: Owner;
  syncState: SyncState;
  retrySync: () => Promise<void>;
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

const knownCoach = (id: string | null | undefined) =>
  id && personas.some((p) => p.id === id) ? id : null;

/** Newest first; the same session from the cloud and this browser counts once. */
function mergeSessions(...lists: SessionRecord[][]): SessionRecord[] {
  const byId = new Map(lists.flat().map((s) => [s.id, s]));
  return [...byId.values()].sort(newestFirst).slice(0, 100);
}

function loadFor(owner: Owner) {
  if (owner !== null) claimGuestData(owner);
  return readLocal(owner);
}

/** Holds one person's data. AppProvider remounts it when the person changes, so nothing carries over. */
function AppProviderInner({ owner, children }: { owner: Owner; children: ReactNode }) {
  const [initial] = useState(() => loadFor(owner));
  const [coachId, setCoachIdState] = useState<string | null>(() => knownCoach(initial.coachId));
  const [micMode, setMicModeState] = useState<MicMode>(initial.micMode ?? "headphones");
  const [micDeviceId, setMicDeviceId] = useState<string>("");
  const [history, setHistory] = useState<SessionRecord[]>(() => mergeSessions(initial.sessions));
  const [doneLessons, setDoneLessons] = useState<Set<number>>(() => new Set(initial.lessons));
  const [customSongs, setCustomSongs] = useState<Song[]>([]);
  // Changes made since opening. They win over a cloud copy that was read before them.
  const changed = useRef<{ coachId?: string | null; micMode?: MicMode; lessons: Record<string, boolean> }>({
    lessons: {},
  });

  const pitch = usePitch();
  const media = useMedia(pitch.stream);

  useEffect(() => {
    loadVoices();
  }, []);

  // Load the account, keep changes it hasn't received yet on top, then send those.
  useEffect(() => {
    if (owner === null) return;
    let cancelled = false;

    void (async () => {
      try {
        const [profile, cloudSessions, cloudLessons] = await Promise.all([
          fetchUserProfile(owner),
          fetchUserSessions(owner),
          fetchDoneLessons(owner),
        ]);
        if (cancelled) return;
        const local = readLocal(owner);
        const now = changed.current;
        const saved = <T,>(isUnsaved: boolean, mine: T, theirs: T | null | undefined) =>
          isUnsaved ? mine : (theirs ?? mine);
        const coach =
          now.coachId !== undefined
            ? now.coachId
            : saved(local.unsaved.coachId, local.coachId, profile?.coachId);
        const mic = now.micMode ?? saved(local.unsaved.micMode, local.micMode, profile?.micMode);
        const lessons = new Set(cloudLessons);
        for (const [id, done] of Object.entries({ ...local.unsaved.lessons, ...now.lessons })) {
          if (done) lessons.add(Number(id));
          else lessons.delete(Number(id));
        }
        updateLocal(owner, (d) => {
          d.coachId = coach;
          d.micMode = mic;
          d.lessons = [...lessons];
          // A coach picked as a guest, for an account that has none yet.
          if (coach && !profile?.coachId) d.unsaved.coachId = true;
        });
        setCoachIdState(knownCoach(coach));
        if (mic) setMicModeState(mic);
        setHistory((prev) => mergeSessions(cloudSessions, prev));
        setDoneLessons(lessons);
      } catch {
        /* offline or rules pending: keep local state */
      }
      if (!cancelled) await uploadUnsaved(owner);
    })();

    return () => {
      cancelled = true;
    };
  }, [owner]);

  const syncState = useSyncExternalStore(onLocalChange, () => syncStateOf(owner));
  const retrySync = useCallback(async () => {
    if (owner !== null) await uploadUnsaved(owner);
  }, [owner]);
  useEffect(() => {
    const onOnline = () => void retrySync();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [retrySync]);

  const setCoachId = useCallback(
    (id: string | null) => {
      setCoachIdState(id);
      changed.current.coachId = id;
      updateLocal(owner, (d) => {
        d.coachId = id;
        d.unsaved.coachId = owner !== null;
      });
      if (owner !== null) void uploadSetting(owner, "coachId", id).catch(() => {});
    },
    [owner],
  );

  const setMicMode = useCallback(
    (mode: MicMode) => {
      setMicModeState(mode);
      changed.current.micMode = mode;
      updateLocal(owner, (d) => {
        d.micMode = mode;
        d.unsaved.micMode = owner !== null;
      });
      if (owner !== null) void uploadSetting(owner, "micMode", mode).catch(() => {});
    },
    [owner],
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
      const saved = newSession(rec);
      updateLocal(owner, (d) => {
        d.sessions = [saved, ...d.sessions.filter((s) => s.id !== saved.id)];
        if (owner !== null) d.unsaved.sessions.push(saved.id);
      });
      setHistory((prev) => mergeSessions(prev, [saved]));
      if (owner !== null) void uploadSession(owner, saved).catch(() => {});
      return saved;
    },
    [owner],
  );

  const toggleLessonDone = useCallback(
    (lessonId: number) => {
      const done = !doneLessons.has(lessonId);
      const change = (ids: Iterable<number>) => {
        const next = new Set(ids);
        if (done) next.add(lessonId);
        else next.delete(lessonId);
        return next;
      };
      setDoneLessons(change);
      changed.current.lessons[lessonId] = done;
      updateLocal(owner, (d) => {
        d.lessons = [...change(d.lessons)];
        if (owner !== null) d.unsaved.lessons[lessonId] = done;
      });
      if (owner !== null) void uploadLesson(owner, lessonId, done).catch(() => {});
    },
    [doneLessons, owner],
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
      owner,
      syncState,
      retrySync,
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
      owner,
      syncState,
      retrySync,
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
  const { user } = useAuth();
  const owner: Owner = user?.uid ?? null;
  if (existing) return <>{children}</>;
  return (
    <AppProviderInner key={owner ?? ""} owner={owner}>
      {children}
    </AppProviderInner>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within an AppProvider");
  return ctx;
}
