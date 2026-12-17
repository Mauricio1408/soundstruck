// Pure scoring: how close the singer is to the target melody, note by note.
import { getTimedNotes, noteToFreq, songDuration, type Song } from "../content/songs";

/** Within this many cents of the target counts as a hit (green). */
export const HIT_CENTS = 50;
/** Within this many cents counts as close (amber). Beyond it is a miss. */
export const CLOSE_CENTS = 100;
/** Frames below this YIN clarity are ignored (breath, consonants, noise). */
export const MIN_CLARITY = 0.8;
/** The first slice of each note (capped at a quarter of the note) is shown but not scored. */
export const ONSET_GRACE_S = 0.12;

export type Verdict = "hit" | "close" | "miss" | "silent";

/** Signed cents from target to sung pitch. Positive = sharp. */
export function cents(hz: number, targetHz: number): number {
  return 1200 * Math.log2(hz / targetHz);
}

/**
 * Cents folded into ±600 so singing a whole octave below or above the melody still scores.
 * A baritone singing a C4 melody at C3 lands on 0, not -1200.
 */
export function foldedCents(hz: number, targetHz: number): number {
  const c = cents(hz, targetHz);
  return c - 1200 * Math.round(c / 1200);
}

export function verdict(hz: number, targetHz: number, clarity = 1): Verdict {
  if (hz <= 0 || clarity < MIN_CLARITY || targetHz <= 0) return "silent";
  const off = Math.abs(foldedCents(hz, targetHz));
  if (off <= HIT_CENTS) return "hit";
  if (off <= CLOSE_CENTS) return "close";
  return "miss";
}

export interface NoteScore {
  index: number;
  note: string;
  lyric?: string;
  /** 0..1 share of voiced frames on this note that were hits (close counts half). */
  accuracy: number;
  /** Mean signed folded cents across voiced frames, or null if never sung. */
  meanCents: number | null;
  voicedFrames: number;
  totalFrames: number;
}

export interface SessionScore {
  /** 0..100 overall score. */
  score: number;
  notes: NoteScore[];
  /** Share of notes the singer voiced at all, 0..1. */
  coverage: number;
  /** Mean of signed cents across voiced notes: negative = tends flat, positive = tends sharp. */
  tendencyCents: number;
}

/** Start time (s) of every note, plus the end of the song as the last entry. */
export function noteStarts(song: Song): number[] {
  const timed = getTimedNotes(song);
  if (timed.length === 0) return [0];
  const out = timed.map((n) => n.startSec);
  out.push(Math.max(timed[timed.length - 1].endSec, songDuration(song)));
  return out;
}

/** Streaming scorer: push one pitch frame per tick while the song plays, then read result(). */
export function createScorer(song: Song) {
  const timed = getTimedNotes(song);
  const totalEnd = timed.length > 0 ? Math.max(timed[timed.length - 1].endSec, songDuration(song)) : 0;
  const targets = timed.map((n) => noteToFreq(n.note));
  const acc = timed.map(() => ({ hits: 0, voiced: 0, total: 0, centsSum: 0 }));
  let cursor = 0;

  function activeIndexAt(t: number): number {
    if (timed.length === 0 || t < 0 || t >= totalEnd) return -1;
    if (cursor >= timed.length || t < timed[cursor].startSec) cursor = 0;
    while (cursor < timed.length && t >= timed[cursor].endSec) cursor++;
    if (cursor < timed.length && t >= timed[cursor].startSec && t < timed[cursor].endSec) {
      return cursor;
    }
    return -1; // inside a rest / instrumental gap
  }

  return {
    /** Returns the verdict for this frame so the UI can colour live feedback. */
    push(t: number, hz: number, clarity: number): { index: number; verdict: Verdict; cents: number | null } {
      const i = activeIndexAt(t);
      if (i < 0) return { index: -1, verdict: "silent", cents: null };
      const note = timed[i];
      const a = acc[i];
      const v = verdict(hz, targets[i], clarity);
      // Every singer scoops into a new note and reacts ~100ms late, so the first slice of each
      // note gets live feedback but isn't scored.
      const graceS = Math.min(ONSET_GRACE_S, (note.endSec - note.startSec) * 0.25);
      if (t - note.startSec < graceS) {
        return { index: i, verdict: v, cents: v === "silent" ? null : foldedCents(hz, targets[i]) };
      }
      a.total++;
      if (v === "silent") return { index: i, verdict: v, cents: null };
      const c = foldedCents(hz, targets[i]);
      a.voiced++;
      a.centsSum += c;
      if (v === "hit") a.hits += 1;
      else if (v === "close") a.hits += 0.5;
      return { index: i, verdict: v, cents: c };
    },

    result(): SessionScore {
      const notes: NoteScore[] = timed.map((n, i) => {
        const a = acc[i];
        return {
          index: i,
          note: n.note,
          lyric: n.lyric,
          accuracy: a.voiced > 0 ? a.hits / a.voiced : 0,
          meanCents: a.voiced > 0 ? a.centsSum / a.voiced : null,
          voicedFrames: a.voiced,
          totalFrames: a.total,
        };
      });
      // A note only counts as sung if the singer voiced at least a quarter of it.
      const sung = notes.filter((n) => n.totalFrames > 0 && n.voicedFrames / n.totalFrames >= 0.25);
      const coverage = notes.length ? sung.length / notes.length : 0;
      const meanAccuracy = sung.length ? sung.reduce((s, n) => s + n.accuracy, 0) / sung.length : 0;
      const tendency = sung.length ? sung.reduce((s, n) => s + (n.meanCents ?? 0), 0) / sung.length : 0;
      return {
        score: Math.round(100 * meanAccuracy * coverage),
        notes,
        coverage,
        tendencyCents: Math.round(tendency),
      };
    },
  };
}
