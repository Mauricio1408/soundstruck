import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ 0: { transcript: string } }>;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

// Listens for the wake phrase "hey coach" via the Web Speech API and fires a callback.
export function useWakeWord(onWake: () => void) {
  const SR: SpeechRecognitionCtor | null =
    typeof window !== "undefined"
      ? ((window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ??
          (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor })
            .webkitSpeechRecognition ??
          null)
      : null;

  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const wantRef = useRef(false);
  const lastFireRef = useRef(0);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;

  const clearRestart = () => {
    if (restartTimer.current) {
      clearTimeout(restartTimer.current);
      restartTimer.current = null;
    }
  };

  const restart = useCallback(
    (rec: SpeechRecognitionInstance) => {
      clearRestart();
      if (!wantRef.current || !SR) {
        setListening(false);
        return;
      }
      restartTimer.current = setTimeout(() => {
        if (!wantRef.current) return;
        try {
          rec.start();
        } catch {
          try {
            const fresh = new SR();
            fresh.continuous = true;
            fresh.interimResults = true;
            fresh.lang = "en-US";
            fresh.onresult = rec.onresult;
            fresh.onend = rec.onend;
            fresh.onerror = rec.onerror;
            recRef.current = fresh;
            fresh.start();
          } catch {
            setListening(false);
            setError("Speech recognition failed to restart.");
          }
        }
      }, 200);
    },
    [SR],
  );

  const start = useCallback(() => {
    if (!SR) return;
    clearRestart();
    if (recRef.current) {
      recRef.current.onend = null;
      try {
        recRef.current.stop();
      } catch {
        /* already stopped */
      }
      recRef.current = null;
    }
    wantRef.current = true;
    setError(null);
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";

    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const txt = e.results[i][0].transcript.toLowerCase().trim();
        setHeard(txt);
        const match = /hey,?\s*coach|hi,?\s*coach|okay\s*coach/.test(txt);
        const now = Date.now();
        if (match && now - lastFireRef.current > 2500) {
          lastFireRef.current = now;
          onWakeRef.current();
        }
      }
    };
    rec.onend = () => {
      restart(rec);
    };
    rec.onerror = (e) => {
      const errType = e?.error ?? "";
      if (errType === "no-speech" || errType === "aborted") return;
      if (errType === "not-allowed" || errType === "service-not-allowed") {
        setError('Microphone permission needed for "Hey Coach".');
        wantRef.current = false;
        setListening(false);
        return;
      }
      if (errType === "network") {
        setError("Network error — use Chrome or check your connection.");
        wantRef.current = false;
        setListening(false);
        return;
      }
    };

    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setError("Could not start speech recognition.");
    }
  }, [SR, restart]);

  const stop = useCallback(() => {
    wantRef.current = false;
    clearRestart();
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    recRef.current = null;
    setListening(false);
    setHeard("");
    setError(null);
  }, []);

  useEffect(() => stop, [stop]);

  const supported = !!SR;
  return useMemo(
    () => ({ supported, listening, heard, error, start, stop }),
    [supported, listening, heard, error, start, stop],
  );
}
