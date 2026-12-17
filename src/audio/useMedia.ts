// Camera, recording, guide-melody synthesis, real audio-track playback, and clip export.
// Microphone capture and pitch tracking live in usePitch.ts; recording borrows its audio track.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getTimedNotes, noteToFreq, type Song } from "../content/songs";
import { extensionForMime, pickRecorderMime } from "./mediaUtils";

interface MelodyClock {
  fromSec: number;
  startCtxTime: number;
}

export interface StartRecordingOptions {
  includeBackingTrack?: boolean;
}

const CAMERA_STORAGE_KEY = "soundstruck:cameraDeviceId";
const VIRTUAL_CAM_RE = /virtual|phone link|obs|snap camera|iriun|droidcam|manycam/i;

function readStoredCameraId(): string {
  try {
    return localStorage.getItem(CAMERA_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function useMedia(micStreamRef?: { current: MediaStream | null }) {
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraDeviceId, setCameraDeviceIdState] = useState<string>(readStoredCameraId);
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
  const mixCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const detachTrackListenersRef = useRef<(() => void) | null>(null);
  const stopResolveRef = useRef<((url: string | null) => void) | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const oscillatorsRef = useRef<OscillatorNode[]>([]);
  const masterGainRef = useRef<GainNode | null>(null);
  const backingDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const melodyClockRef = useRef<MelodyClock | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioMediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const usingAudioElRef = useRef(false);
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
      backingDestRef.current = null;
      audioMediaSourceRef.current = null;
    }
    return playbackCtxRef.current;
  }, []);

  const ensureBackingDest = useCallback((ctx: AudioContext): MediaStreamAudioDestinationNode => {
    if (!backingDestRef.current) {
      backingDestRef.current = ctx.createMediaStreamDestination();
    }
    return backingDestRef.current;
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

  const setCameraDeviceId = useCallback((id: string) => {
    setCameraDeviceIdState(id);
    try {
      if (id) localStorage.setItem(CAMERA_STORAGE_KEY, id);
      else localStorage.removeItem(CAMERA_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const startCamera = useCallback(async (deviceId?: string) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Camera access requires HTTPS or localhost in a modern browser.");
      return false;
    }
    const reqId = ++camReqIdRef.current;
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;

    const attachStream = (stream: MediaStream) => {
      if (!mountedRef.current || reqId !== camReqIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      camStreamRef.current = stream;
      const activeId = stream.getVideoTracks()[0]?.getSettings()?.deviceId ?? deviceId ?? "";
      if (activeId) setCameraDeviceId(activeId);
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        videoElRef.current.play().catch(() => {});
      }
      setCameraStream(stream);
      setCameraOn(true);
      setError(null);
    };

    // If no explicit deviceId was passed, prefer a real physical webcam over virtual cameras
    // (like Windows Phone Link or OBS Virtual Camera) when labels are available.
    let targetDeviceId = deviceId?.trim() || "";
    if (!targetDeviceId && navigator.mediaDevices.enumerateDevices) {
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        const cams = list.filter((d) => d.kind === "videoinput" && d.deviceId);
        const physical = cams.find((c) => c.label && !VIRTUAL_CAM_RE.test(c.label));
        if (physical) targetDeviceId = physical.deviceId;
      } catch {
        /* fall back to default */
      }
    }

    try {
      const videoConstraint: MediaTrackConstraints = targetDeviceId
        ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };
      const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint });
      attachStream(stream);
      return true;
    } catch (e: unknown) {
      if (!mountedRef.current || reqId !== camReqIdRef.current) return false;
      const err = e as { name?: string; message?: string };
      const name = err?.name ?? "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError(
          "Camera permission was denied. Allow access from your browser's address bar, then try again.",
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError("Selected camera was not found. Pick another camera or check your connection.");
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        setError("That camera is in use by another app or locked by Windows. Close it and try again.");
      } else if (name === "OverconstrainedError") {
        try {
          // Retry keeping the exact chosen device (without forcing 1280x720) before falling back.
          const retryVideo: MediaTrackConstraints | boolean = targetDeviceId
            ? { deviceId: { exact: targetDeviceId } }
            : true;
          const stream = await navigator.mediaDevices.getUserMedia({ video: retryVideo });
          attachStream(stream);
          return true;
        } catch {
          if (mountedRef.current && reqId === camReqIdRef.current) {
            setError("Could not open the selected camera. Try another device.");
          }
        }
      } else {
        setError(`Camera access failed: ${err?.message ?? "Unknown error"}.`);
      }
      return false;
    }
  }, [setCameraDeviceId]);

  const cleanupMixCtx = useCallback(() => {
    if (mixCtxRef.current) {
      mixCtxRef.current.close().catch(() => {});
      mixCtxRef.current = null;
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
      cleanupMixCtx();
      return Promise.resolve(null);
    }
    return new Promise<string | null>((resolve) => {
      stopResolveRef.current = resolve;
      try {
        rec.stop();
      } catch {
        stopResolveRef.current = null;
        cleanupMixCtx();
        resolve(null);
      }
    });
  }, [cleanupMixCtx]);

  const startRecording = useCallback(
    (opts: StartRecordingOptions = {}) => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        return;
      }
      if (typeof MediaRecorder === "undefined") {
        setError("Recording isn't supported in this browser.");
        return;
      }
      const micTracks = micStreamRef?.current
        ? micStreamRef.current.getAudioTracks().filter((t) => t.readyState === "live")
        : [];
      const videoTracks = camStreamRef.current
        ? camStreamRef.current.getVideoTracks().filter((t) => t.readyState === "live")
        : [];

      if (micTracks.length === 0 && videoTracks.length === 0) {
        setError("Turn on the microphone or camera before recording.");
        return;
      }

      const finalTracks: MediaStreamTrack[] = [...videoTracks];
      const watchedTracks: MediaStreamTrack[] = [...micTracks, ...videoTracks];

      cleanupMixCtx();
      const shouldMixBacking = opts.includeBackingTrack !== false && micTracks.length > 0;
      if (shouldMixBacking) {
        try {
          const ctx = getPlaybackContext();
          if (ctx) {
            const backingDest = ensureBackingDest(ctx);
            const mixCtx = new AudioContext();
            mixCtxRef.current = mixCtx;
            const outDest = mixCtx.createMediaStreamDestination();
            mixCtx.createMediaStreamSource(new MediaStream(micTracks)).connect(outDest);
            if (backingDest.stream.getAudioTracks().length > 0) {
              const backingGain = mixCtx.createGain();
              backingGain.gain.value = 0.7;
              mixCtx.createMediaStreamSource(backingDest.stream).connect(backingGain).connect(outDest);
            }
            finalTracks.push(...outDest.stream.getAudioTracks());
          } else {
            finalTracks.push(...micTracks);
          }
        } catch {
          cleanupMixCtx();
          finalTracks.push(...micTracks);
        }
      } else {
        finalTracks.push(...micTracks);
      }

      const stream = new MediaStream(finalTracks);
      const hasVideo = videoTracks.length > 0;
      const mime = pickRecorderMime(hasVideo);

      chunksRef.current = [];
      try {
        const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        const finalMime = rec.mimeType || mime || (hasVideo ? "video/webm" : "audio/webm");
        rec.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        rec.onstop = () => {
          detachTrackListenersRef.current?.();
          detachTrackListenersRef.current = null;
          cleanupMixCtx();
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
          cleanupMixCtx();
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
            if (mountedRef.current) {
              setError("Recording stopped because the microphone or camera turned off.");
            }
            void stopRecording();
          }
        };
        watchedTracks.forEach((t) => t.addEventListener("ended", onTrackEnded));
        detachTrackListenersRef.current = () => {
          watchedTracks.forEach((t) => t.removeEventListener("ended", onTrackEnded));
        };
        recorderRef.current = rec;
        rec.start(1000);
        setRecording(true);
        setRecStartTime(Date.now());
        setError(null);
      } catch {
        detachTrackListenersRef.current?.();
        detachTrackListenersRef.current = null;
        cleanupMixCtx();
        recorderRef.current = null;
        setError("Could not start recording. Check your microphone or camera.");
      }
    },
    [micStreamRef, stopRecording, cleanupMixCtx, getPlaybackContext, ensureBackingDest],
  );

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

  const stopAudioTrack = useCallback(() => {
    usingAudioElRef.current = false;
    const el = audioElRef.current;
    if (el) {
      el.pause();
    }
  }, []);

  const stopMelody = useCallback(() => {
    melodyClockRef.current = null;
    stopAudioTrack();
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
  }, [stopAudioTrack]);

  const playMelody = useCallback(
    (song: Song, fromSec = 0): { startCtxTime: number } | null => {
      stopMelody();
      const ctx = getPlaybackContext();
      if (!ctx) return null;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});

      const backingDest = ensureBackingDest(ctx);

      // Real audio track (Jamendo CC stream or local BYO MP3/WAV)
      if (song.audioUrl) {
        let el = audioElRef.current;
        if (!el) {
          el = new Audio();
          el.crossOrigin = "anonymous";
          el.preload = "auto";
          audioElRef.current = el;
        }
        if (el.src !== song.audioUrl) {
          el.src = song.audioUrl;
        }
        if (!audioMediaSourceRef.current) {
          try {
            const srcNode = ctx.createMediaElementSource(el);
            srcNode.connect(ctx.destination);
            srcNode.connect(backingDest);
            audioMediaSourceRef.current = srcNode;
          } catch {
            /* fallback to direct HTMLAudio playback if CORS blocks Web Audio routing */
          }
        }
        el.currentTime = Math.max(0, fromSec);
        usingAudioElRef.current = true;
        el.play().catch(() => {
          if (mountedRef.current) {
            setError("Could not play this track. Try pressing Play again or pick another song.");
          }
        });
        return { startCtxTime: ctx.currentTime };
      }

      const master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      master.connect(backingDest);
      masterGainRef.current = master;

      const startCtxTime = ctx.currentTime + 0.05;
      const scheduled: OscillatorNode[] = [];
      const timed = getTimedNotes(song);

      for (const n of timed) {
        if (n.endSec > fromSec) {
          const startAt = startCtxTime + Math.max(0, n.startSec - fromSec);
          const playDur = n.endSec - Math.max(n.startSec, fromSec);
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
      }

      oscillatorsRef.current = scheduled;
      melodyClockRef.current = { fromSec, startCtxTime };
      return { startCtxTime };
    },
    [getPlaybackContext, ensureBackingDest, stopMelody],
  );

  const getSongTime = useCallback((): number | null => {
    if (usingAudioElRef.current && audioElRef.current) {
      return audioElRef.current.currentTime;
    }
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

  const downloadRecording = useCallback(() => {
    const blob = recordedBlobRef.current;
    if (!blob) return;
    const mime = recordedMimeRef.current;
    const hasVideo = mime.toLowerCase().includes("video");
    const ext = extensionForMime(mime, hasVideo);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `soundstruck-recording.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const clearRecording = useCallback(() => {
    recordedBlobRef.current = null;
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecordedUrl(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      camReqIdRef.current += 1;
      detachTrackListenersRef.current?.();
      detachTrackListenersRef.current = null;
      cleanupMixCtx();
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
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.src = "";
        audioElRef.current = null;
      }
      playbackCtxRef.current?.close().catch(() => {});
      playbackCtxRef.current = null;
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
    };
  }, [stopMelody, cleanupMixCtx]);

  return useMemo(
    () => ({
      cameraOn,
      cameraDeviceId,
      setCameraDeviceId,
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
      downloadAs: downloadRecording,
      downloadRecording,
      clearRecording,
      clearError,
    }),
    [
      cameraOn,
      cameraDeviceId,
      setCameraDeviceId,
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
      downloadRecording,
      clearRecording,
      clearError,
    ],
  );
}
