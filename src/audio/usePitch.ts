// Microphone + off-main-thread pitch tracking. Replaces the per-frame autocorrelation
// loop that used to run in useAudioEngine on the main thread.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import processorUrl from "./pitch-processor.ts?worker&url";
import type { PitchFrame } from "./yin";

export type MicStatus = "off" | "requesting" | "on" | "denied" | "unavailable" | "error";

export interface MicOptions {
  /**
   * Speakers mode: turn on the browser's echo cancellation so the guide melody coming out of
   * the speakers isn't scored as your voice. Headphones mode (false) keeps the raw signal.
   */
  echoCancellation?: boolean;
  /** Optional audioinput deviceId from navigator.mediaDevices.enumerateDevices(). */
  deviceId?: string;
}

const SILENT: PitchFrame = { hz: 0, clarity: 0, rms: 0 };

export function usePitch() {
  const [status, setStatus] = useState<MicStatus>("off");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  /** Latest frame. A ref, not state, so 90 updates a second don't re-render React. */
  const frameRef = useRef<PitchFrame>(SILENT);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodeRef = useRef<AudioWorkletNode | null>(null);
  const detachEndedRef = useRef<(() => void) | null>(null);
  const listeners = useRef(new Set<(f: PitchFrame) => void>());
  const reqIdRef = useRef(0);
  const mountedRef = useRef(true);

  const stop = useCallback(() => {
    reqIdRef.current += 1;
    detachEndedRef.current?.();
    detachEndedRef.current = null;
    nodeRef.current?.port.close();
    nodeRef.current?.disconnect();
    nodeRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    frameRef.current = SILENT;
    if (mountedRef.current) {
      setStatus("off");
    }
  }, []);

  const start = useCallback(
    async ({ echoCancellation = false, deviceId }: MicOptions = {}) => {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
        setStatus("unavailable");
        setErrorMessage("This browser can't analyse your microphone. Try Chrome, Edge or Arc.");
        return false;
      }
      stop();
      const reqId = reqIdRef.current;
      setStatus("requesting");
      setErrorMessage(null);
      let stream: MediaStream | null = null;
      let ctx: AudioContext | null = null;
      try {
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation,
          noiseSuppression: false,
          autoGainControl: false,
          ...(deviceId ? { deviceId: { ideal: deviceId } } : {}),
        };
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        if (!mountedRef.current || reqId !== reqIdRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }
        ctx = new AudioContext({ latencyHint: "interactive" });
        await ctx.audioWorklet.addModule(processorUrl);
        if (!mountedRef.current || reqId !== reqIdRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          ctx.close().catch(() => {});
          return false;
        }
        const node = new AudioWorkletNode(ctx, "soundstruck-pitch", { numberOfOutputs: 0 });
        node.port.onmessage = (e: MessageEvent<PitchFrame>) => {
          frameRef.current = e.data;
          listeners.current.forEach((fn) => fn(e.data));
        };
        ctx.createMediaStreamSource(stream).connect(node);
        if (ctx.state === "suspended") ctx.resume().catch(() => {});

        const audioTracks = stream.getAudioTracks();
        const onTrackEnded = () => {
          if (!mountedRef.current || reqId !== reqIdRef.current) return;
          stop();
          setStatus("error");
          setErrorMessage("Microphone disconnected. Reconnect it and try again.");
        };
        audioTracks.forEach((t) => t.addEventListener("ended", onTrackEnded));
        detachEndedRef.current = () => {
          audioTracks.forEach((t) => t.removeEventListener("ended", onTrackEnded));
        };

        streamRef.current = stream;
        ctxRef.current = ctx;
        nodeRef.current = node;
        setStatus("on");
        return true;
      } catch (e) {
        stream?.getTracks().forEach((t) => t.stop());
        ctx?.close().catch(() => {});
        if (!mountedRef.current || reqId !== reqIdRef.current) {
          return false;
        }
        const name = (e as DOMException)?.name ?? "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setStatus("denied");
          setErrorMessage("Microphone access is blocked. Allow it from the lock icon in the address bar, then try again.");
        } else if (name === "NotFoundError") {
          setStatus("unavailable");
          setErrorMessage("No microphone found. Plug one in and try again.");
        } else {
          setStatus("error");
          setErrorMessage("The microphone couldn't start. Close other apps using it and try again.");
        }
        return false;
      }
    },
    [stop],
  );

  /** Subscribe to every pitch frame (for canvases and scorers). Returns an unsubscribe. */
  const subscribe = useCallback((fn: (f: PitchFrame) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop();
    };
  }, [stop]);

  return useMemo(
    () => ({ status, errorMessage, frameRef, start, stop, subscribe, stream: streamRef }),
    [status, errorMessage, start, stop, subscribe],
  );
}
