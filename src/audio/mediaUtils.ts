// Cross-browser MediaRecorder MIME negotiation and file extension helpers.

const VIDEO_MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4",
];

const AUDIO_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

export function pickRecorderMime(
  hasVideo: boolean,
  isTypeSupported?: (mime: string) => boolean,
): string {
  const check =
    isTypeSupported ??
    (typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function"
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : null);
  if (!check) return "";
  const list = hasVideo ? VIDEO_MIME_CANDIDATES : AUDIO_MIME_CANDIDATES;
  for (const candidate of list) {
    try {
      if (check(candidate)) return candidate;
    } catch {
      /* ignore unsupported probe */
    }
  }
  return "";
}

export function extensionForMime(mime: string, hasVideo: boolean): string {
  const lower = mime.toLowerCase();
  if (lower.includes("mp4")) return hasVideo ? "mp4" : "m4a";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("webm")) return hasVideo ? "webm" : "weba";
  return hasVideo ? "webm" : "weba";
}
