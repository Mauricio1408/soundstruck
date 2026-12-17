import { useCallback, useEffect, useState } from "react";

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

export function useMediaDevices() {
  const [mics, setMics] = useState<MediaDeviceOption[]>([]);
  const [cameras, setCameras] = useState<MediaDeviceOption[]>([]);

  const refresh = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const nextMics: MediaDeviceOption[] = [];
      const nextCameras: MediaDeviceOption[] = [];
      let micIdx = 1;
      let camIdx = 1;
      for (const d of list) {
        if (!d.deviceId) continue;
        if (d.kind === "audioinput") {
          nextMics.push({ deviceId: d.deviceId, label: d.label || `Microphone ${micIdx++}` });
        } else if (d.kind === "videoinput") {
          nextCameras.push({ deviceId: d.deviceId, label: d.label || `Camera ${camIdx++}` });
        }
      }
      setMics(nextMics);
      setCameras(nextCameras);
    } catch {
      /* enumerateDevices unavailable */
    }
  }, []);

  useEffect(() => {
    void refresh();
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onChange = () => void refresh();
    md.addEventListener("devicechange", onChange);
    return () => md.removeEventListener("devicechange", onChange);
  }, [refresh]);

  return { mics, cameras, refresh };
}
