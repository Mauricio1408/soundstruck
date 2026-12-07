// Camera, recording, guide-melody synthesis, frame capture, and clip export.
// Microphone capture and pitch tracking live in usePitch.ts; recording borrows its audio track.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { noteToFreq, type Song } from "../content/songs";

interface MelodyClock {
  fromSec: number;
  startCtxTime: number;
}

export function useMedia(micStreamRef?: { current: MediaStream | null }) {
  const [cameraOn, setCameraOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>("audio/webm");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recStartTime, setRecStartTime] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const camStreamRef = useRef<MediaStream | null>(null);
  const camReqIdRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const detachTrackListenersRef = useRef<(() => void) | null>(null);
  const stopResolveRef = useRef<((url: string | null) => void) | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const oscillatorsRef = useRef<OscillatorNode[]>([]);
  const masterGainRef = useRef<GainNode | null>(null);
  const melodyClockRef = useRef<MelodyClock | null>(null);
  const recordedBlobRef = useRef<Blob | null>(null);
  const recordedUrlRef = useRef<string | null>(null);
  const recordedMimeRef = useRef<string>("audio/webm");

  const getPlaybackContext = useCallback((): AudioContext | null => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!playbackCtxRef.current || playbackCtxRef.current.state === "closed") {
      playbackCtxRef.current = new AudioCtx();
    }
    return playbackCtxRef.current;
  }, []);

  const unlockAudio = useCallback(() => {
    try {
      const ctx = getPlaybackContext();
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
    } catch {
      /* audio blocked */
    }
  }, [getPlaybackContext]);

  const setVideoEl = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
    if (el && camStreamRef.current) {
      el.srcObject = camStreamRef.current;
      el.play().catch(() => {});
    }
  }, []);

  const stopCamera = useCallback(() => {
    camReqIdRef.current += 1;
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    if (mountedRef.current) {
      setCameraStream(null);
      setCameraOn(false);
    }
  }, []);

  const startCamera = useCallback(async () => {
    const reqId = ++camReqIdRef.current;
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;

    const attachStream = (stream: MediaStream) => {
      if (!mountedRef.current || reqId !== camReqIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      camStreamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        videoElRef.current.play().catch(() => {});
      }
      setCameraStream(stream);
      setCameraOn(true);
      setError(null);
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      attachStream(stream);
    } catch (e: unknown) {
      if (!mountedRef.current || reqId !== camReqIdRef.current) return;
      const err = e as { name?: string; message?: string };
      const name = err?.name ?? "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError(
          "Camera permission was denied. Allow access from your browser's address bar, then try again.",
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError("No camera found on this device.");
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        setError("Camera is in use by another application. Close it and try again.");
      } else if (name === "OverconstrainedError") {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true });
          attachStream(stream);
          return;
        } catch {
          if (mountedRef.current && reqId === camReqIdRef.current) {
            setError("Camera access failed. Please check your browser settings.");
          }
        }
      } else {
        setError(`Camera access failed: ${err?.message ?? "Unknown error"}.`);
      }
    }
  }, []);

  const stopRecording = useCallback((): Promise<string | null> => {
    detachTrackListenersRef.current?.();
    detachTrackListenersRef.current = null;
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (mountedRef.current) {
      setRecording(false);
      setRecStartTime(null);
    }
    if (!rec || rec.state === "inactive") {
      return Promise.resolve(null);
    }
    return new Promise<string | null>((resolve) => {
      stopResolveRef.current = resolve;
      try {
        rec.stop();
      } catch {
        stopResolveRef.current = null;
        resolve(null);
      }
    });
  }, []);

  const startRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setError("Recording isn't supported in this browser.");
      return;
    }
    const tracks: MediaStreamTrack[] = [];
    if (micStreamRef?.current) {
      tracks.push(...micStreamRef.current.getAudioTracks().filter((t) => t.readyState === "live"));
    }
    if (camStreamRef.current) {
      tracks.push(...camStreamRef.current.getVideoTracks().filter((t) => t.readyState === "live"));
    }
    if (tracks.length === 0) {
      setError("Turn on the microphone or camera before recording.");
      return;
    }
    const stream = new MediaStream(tracks);
    const hasVideo = stream.getVideoTracks().length > 0;
    const preferredMime = hasVideo ? "video/webm" : "audio/webm";
    const mime =
      typeof MediaRecorder.isTypeSupported === "function" &&
      MediaRecorder.isTypeSupported(preferredMime)
        ? preferredMime
        : "";

    chunksRef.current = [];
    try {
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const finalMime = rec.mimeType || preferredMime;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        detachTrackListenersRef.current?.();
        detachTrackListenersRef.current = null;
        if (recorderRef.current === rec) {
          recorderRef.current = null;
        }
        const resolveStop = stopResolveRef.current;
        stopResolveRef.current = null;
        if (!mountedRef.current) {
          resolveStop?.(null);
          return;
        }
        const blob = new Blob(chunksRef.current, { type: finalMime });
        recordedBlobRef.current = blob;
        if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
        const nextUrl = URL.createObjectURL(blob);
        recordedUrlRef.current = nextUrl;
        recordedMimeRef.current = finalMime;
        setRecordedUrl(nextUrl);
        setRecordedMime(finalMime);
        setRecording(false);
        setRecStartTime(null);
        resolveStop?.(nextUrl);
      };
      rec.onerror = () => {
        detachTrackListenersRef.current?.();
        detachTrackListenersRef.current = null;
        if (recorderRef.current === rec) {
          recorderRef.current = null;
        }
        const resolveStop = stopResolveRef.current;
        stopResolveRef.current = null;
        if (mountedRef.current) {
          setRecording(false);
          setRecStartTime(null);
          setError("Recording stopped unexpectedly.");
        }
        resolveStop?.(null);
      };
      const onTrackEnded = () => {
        if (recorderRef.current === rec && rec.state !== "inactive") {
          void stopRecording();
        }
      };
      tracks.forEach((t) => t.addEventListener("ended", onTrackEnded));
      detachTrackListenersRef.current = () => {
        tracks.forEach((t) => t.removeEventListener("ended", onTrackEnded));
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      setRecStartTime(Date.now());
      setError(null);
    } catch {
      detachTrackListenersRef.current?.();
      detachTrackListenersRef.current = null;
      recorderRef.current = null;
      setError("Could not start recording. Check your microphone or camera.");
    }
  }, [micStreamRef, stopRecording]);

  const captureFrame = useCallback((): string | null => {
    const v = videoElRef.current;
    if (!v || !camStreamRef.current) return null;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth || 640;
    canvas.height = v.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  }, []);

  const stopMelody = useCallback(() => {
    melodyClockRef.current = null;
    for (const osc of oscillatorsRef.current) {
      osc.onended = null;
      try {
        osc.stop();
      } catch {
        /* already stopped */
      }
      try {
        osc.disconnect();
      } catch {
        /* already disconnected */
      }
    }
    oscillatorsRef.current = [];
    if (masterGainRef.current) {
      try {
        masterGainRef.current.disconnect();
      } catch {
        /* already disconnected */
      }
      masterGainRef.current = null;
    }
  }, []);

  const playMelody = useCallback(
    (song: Song, fromSec = 0): { startCtxTime: number } | null => {
      stopMelody();
      const ctx = getPlaybackContext();
      if (!ctx) return null;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});

      const master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      masterGainRef.current = master;

      const secPerBeat = 60 / song.bpm;
      const startCtxTime = ctx.currentTime + 0.05;
      let noteStart = 0;
      const scheduled: OscillatorNode[] = [];

      song.melody.forEach((n) => {
        const dur = n.beats * secPerBeat;
        const noteEnd = noteStart + dur;
        if (noteEnd > fromSec) {
          const startAt = startCtxTime + Math.max(0, noteStart - fromSec);
          const playDur = noteEnd - Math.max(noteStart, fromSec);
          const freq = noteToFreq(n.note);
          if (freq > 0 && playDur > 0) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0, startAt);
            gain.gain.linearRampToValueAtTime(0.22, startAt + Math.min(0.02, playDur * 0.25));
            gain.gain.setValueAtTime(0.22, startAt + playDur * 0.75);
            gain.gain.linearRampToValueAtTime(0.0001, startAt + playDur * 0.98);
            osc.connect(gain).connect(master);
            osc.onended = () => {
              osc.disconnect();
              gain.disconnect();
            };
            osc.start(startAt);
            osc.stop(startAt + playDur);
            scheduled.push(osc);
          }
        }
        noteStart = noteEnd;
      });

      oscillatorsRef.current = scheduled;
      melodyClockRef.current = { fromSec, startCtxTime };
      return { startCtxTime };
    },
    [getPlaybackContext, stopMelody],
  );

  const getSongTime = useCallback((): number | null => {
    const clock = melodyClockRef.current;
    const ctx = playbackCtxRef.current;
    if (!clock || !ctx || ctx.state !== "running") return null;
    return clock.fromSec + Math.max(0, ctx.currentTime - clock.startCtxTime);
  }, []);

  const playClick = useCallback(
    (accent = false) => {
      try {
        const ctx = getPlaybackContext();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(accent ? 1046.5 : 783.99, now);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.connect(gain).connect(ctx.destination);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
        osc.start(now);
        osc.stop(now + 0.07);
      } catch {
        /* audio blocked */
      }
    },
    [getPlaybackContext],
  );

  const downloadAs = useCallback((format: "video" | "audio") => {
    const blob = recordedBlobRef.current;
    if (!blob) return;

    if (format === "audio" && recordedMimeRef.current.includes("video")) {
      const audioBlob = new Blob(chunksRef.current, { type: "audio/webm" });
      const url = URL.createObjectURL(audioBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "soundstruck-recording.weba";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      const ext = format === "video" ? "webm" : "weba";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `soundstruck-recording.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      camReqIdRef.current += 1;
      detachTrackListenersRef.current?.();
      detachTrackListenersRef.current = null;
      const resolveStop = stopResolveRef.current;
      stopResolveRef.current = null;
      resolveStop?.(null);
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (rec) {
        rec.ondataavailable = null;
        rec.onstop = null;
        rec.onerror = null;
        if (rec.state !== "inactive") {
          try {
            rec.stop();
          } catch {
            /* already stopped */
          }
        }
      }
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
      stopMelody();
      playbackCtxRef.current?.close().catch(() => {});
      playbackCtxRef.current = null;
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
    };
  }, [stopMelody]);

  return useMemo(
    () => ({
      cameraOn,
      recording,
      recordedUrl,
      recordedMime,
      recordedBlobRef,
      cameraStream,
      error,
      recStartTime,
      setVideoEl,
      startCamera,
      stopCamera,
      startRecording,
      stopRecording,
      captureFrame,
      unlockAudio,
      playMelody,
      stopMelody,
      getSongTime,
      playClick,
      downloadAs,
      clearError,
    }),
    [
      cameraOn,
      recording,
      recordedUrl,
      recordedMime,
      cameraStream,
      error,
      recStartTime,
      setVideoEl,
      startCamera,
      stopCamera,
      startRecording,
      stopRecording,
      captureFrame,
      unlockAudio,
      playMelody,
      stopMelody,
      getSongTime,
      playClick,
      downloadAs,
      clearError,
    ],
  );
}
