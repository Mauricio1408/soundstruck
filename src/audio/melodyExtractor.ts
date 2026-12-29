// Client-side audio-to-melody extraction using Spotify's @spotify/basic-pitch (lazy-loaded).
import { midiToNote, type TimedNote } from "../content/songs";

// Our own copy, from the installed @spotify/basic-pitch package. Update both together.
const BASIC_PITCH_MODEL_URL = "/models/basic-pitch-1.0.1/model.json";
const TARGET_SAMPLE_RATE = 22050;
// Singing vocal range filter: A2 (45) to C6 (84)
const MIN_VOCAL_MIDI = 45;
const MAX_VOCAL_MIDI = 84;

async function decodeToMono22k(arrayBuffer: ArrayBuffer): Promise<{
  mono: Float32Array;
  durationSec: number;
}> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const tempCtx = new AudioCtx();
  try {
    const decoded = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
    const durationSec = decoded.duration;
    const frameCount = Math.max(1, Math.ceil(durationSec * TARGET_SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return { mono: rendered.getChannelData(0), durationSec };
  } finally {
    tempCtx.close().catch(() => {});
  }
}

/**
 * Extracts a singable monophonic melody line (TimedNote[]) from any decoded audio ArrayBuffer.
 * Dynamically imports @spotify/basic-pitch so the initial bundle stays lean.
 */
export async function extractMelodyFromAudio(
  arrayBuffer: ArrayBuffer,
  onProgress?: (pct: number) => void,
): Promise<{ timedNotes: TimedNote[]; durationSec: number }> {
  onProgress?.(5);
  const { mono, durationSec } = await decodeToMono22k(arrayBuffer);
  onProgress?.(15);

  const bp = await import("@spotify/basic-pitch");
  const model = new bp.BasicPitch(BASIC_PITCH_MODEL_URL);

  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];

  await model.evaluateModel(
    mono,
    (f: number[][], o: number[][], c: number[][]) => {
      frames.push(...f);
      onsets.push(...o);
      contours.push(...c);
    },
    (pct: number) => {
      onProgress?.(Math.min(95, Math.round(15 + pct * 80)));
    },
  );

  const rawPoly = bp.outputToNotesPoly(frames, onsets, 0.55, 0.35, 6);
  const withBends = bp.addPitchBendsToNoteEvents(contours, rawPoly);
  const noteEvents = bp.noteFramesToTime(withBends);

  // Filter to singing vocal range and collapse overlapping polyphony to the dominant melody note
  const vocal = noteEvents
    .filter((n) => n.pitchMidi >= MIN_VOCAL_MIDI && n.pitchMidi <= MAX_VOCAL_MIDI && n.durationSeconds >= 0.09)
    .sort((a, b) => a.startTimeSeconds - b.startTimeSeconds || b.amplitude - a.amplitude);

  const monophonic: TimedNote[] = [];
  for (const n of vocal) {
    const startSec = Number(n.startTimeSeconds.toFixed(3));
    const endSec = Number((n.startTimeSeconds + n.durationSeconds).toFixed(3));
    const prev = monophonic[monophonic.length - 1];
    if (prev && startSec < prev.endSec) {
      // Trim previous note cleanly if the new note starts significantly later; otherwise skip chord tone
      if (startSec - prev.startSec >= 0.12) {
        prev.endSec = startSec;
      } else {
        continue;
      }
    }
    monophonic.push({
      startSec,
      endSec,
      midi: n.pitchMidi,
      note: midiToNote(n.pitchMidi),
    });
  }

  onProgress?.(100);
  return { timedNotes: monophonic, durationSec };
}
