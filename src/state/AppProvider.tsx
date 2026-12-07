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

export const COACH_STORAGE_KEY = "soundstruck:coach";
export const MIC_MODE_STORAGE_KEY = "soundstruck:micMode";

export type MicMode = "headphones" | "speakers";

export interface AppContextValue {
  coachId: string | null;
  coach: Persona | null;
  setCoachId: (id: string | null) => void;
  micMode: MicMode;
  setMicMode: (mode: MicMode) => void;
  startMic: (modeOverride?: MicMode) => Promise<boolean>;
  pitch: ReturnType<typeof usePitch>;
  media: ReturnType<typeof useMedia>;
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

function AppProviderInner({ children }: { children: ReactNode }) {
  const [coachId, setCoachIdState] = useState<string | null>(readStoredCoach);
  const [micMode, setMicModeState] = useState<MicMode>(readStoredMicMode);

  const pitch = usePitch();
  const media = useMedia(pitch.stream);

  useEffect(() => {
    loadVoices();
  }, []);

  const setCoachId = useCallback((id: string | null) => {
    setCoachIdState(id);
    try {
      if (id) localStorage.setItem(COACH_STORAGE_KEY, id);
      else localStorage.removeItem(COACH_STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const setMicMode = useCallback((mode: MicMode) => {
    setMicModeState(mode);
    try {
      localStorage.setItem(MIC_MODE_STORAGE_KEY, mode);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const startPitch = pitch.start;
  const startMic = useCallback(
    (modeOverride?: MicMode) => {
      const mode = modeOverride ?? micMode;
      return startPitch({ echoCancellation: mode === "speakers" });
    },
    [micMode, startPitch],
  );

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
      startMic,
      pitch,
      media,
    }),
    [coachId, coach, setCoachId, micMode, setMicMode, startMic, pitch, media],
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
