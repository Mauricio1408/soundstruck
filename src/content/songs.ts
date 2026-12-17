// Note -> frequency helpers, timed song model, and built-in public-domain vocal melodies.
const NOTE_INDEX: Record<string, number> = {
  C: 0,
  "C#": 1,
  D: 2,
  "D#": 3,
  E: 4,
  F: 5,
  "F#": 6,
  G: 7,
  "G#": 8,
  A: 9,
  "A#": 10,
  B: 11,
};

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export function noteToMidi(note: string): number {
  const m = note.match(/^([A-G]#?)(\d)$/);
  if (!m) return 0;
  return NOTE_INDEX[m[1]] + (parseInt(m[2], 10) + 1) * 12;
}

export function midiToNote(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function noteToFreq(note: string): number {
  const midi = noteToMidi(note);
  if (midi <= 0) return 0;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface MelodyNote {
  note: string;
  beats: number;
  lyric?: string;
}

export interface TimedNote {
  startSec: number;
  endSec: number;
  midi: number;
  note: string;
  lyric?: string;
}

export interface LyricWord {
  startSec: number;
  endSec: number;
  text: string;
}

export interface LyricLine {
  startSec: number;
  endSec: number;
  text: string;
  words?: LyricWord[];
}

export interface Song {
  id: string;
  title: string;
  artist?: string;
  key?: string;
  bpm: number;
  durationSec?: number;
  source?: "builtin" | "jamendo" | "local";
  audioUrl?: string;
  attribution?: string;
  lyricOffsetSec?: number;
  melody: MelodyNote[];
  timedNotes?: TimedNote[];
  lyrics?: LyricLine[];
}

export const songs: Song[] = [
  {
    id: "happy-birthday",
    title: "Happy Birthday",
    bpm: 110,
    source: "builtin",
    melody: [
      { note: "C4", beats: 0.75, lyric: "Hap" },
      { note: "C4", beats: 0.25, lyric: "py" },
      { note: "D4", beats: 1, lyric: "birth" },
      { note: "C4", beats: 1, lyric: "day" },
      { note: "F4", beats: 1, lyric: "to" },
      { note: "E4", beats: 2, lyric: "you" },
      { note: "C4", beats: 0.75, lyric: "Hap" },
      { note: "C4", beats: 0.25, lyric: "py" },
      { note: "D4", beats: 1, lyric: "birth" },
      { note: "C4", beats: 1, lyric: "day" },
      { note: "G4", beats: 1, lyric: "to" },
      { note: "F4", beats: 2, lyric: "you" },
      { note: "C4", beats: 0.75, lyric: "Hap" },
      { note: "C4", beats: 0.25, lyric: "py" },
      { note: "C5", beats: 1, lyric: "birth" },
      { note: "A4", beats: 1, lyric: "day" },
      { note: "F4", beats: 1, lyric: "dear" },
      { note: "E4", beats: 1, lyric: "one" },
      { note: "D4", beats: 2, lyric: "" },
      { note: "A#4", beats: 0.75, lyric: "Hap" },
      { note: "A#4", beats: 0.25, lyric: "py" },
      { note: "A4", beats: 1, lyric: "birth" },
      { note: "F4", beats: 1, lyric: "day" },
      { note: "G4", beats: 1, lyric: "to" },
      { note: "F4", beats: 2, lyric: "you" },
    ],
  },
  {
    id: "twinkle",
    title: "Twinkle Twinkle Little Star",
    bpm: 100,
    source: "builtin",
    melody: [
      { note: "C4", beats: 1, lyric: "Twin" },
      { note: "C4", beats: 1, lyric: "kle" },
      { note: "G4", beats: 1, lyric: "twin" },
      { note: "G4", beats: 1, lyric: "kle" },
      { note: "A4", beats: 1, lyric: "lit" },
      { note: "A4", beats: 1, lyric: "tle" },
      { note: "G4", beats: 2, lyric: "star" },
      { note: "F4", beats: 1, lyric: "How" },
      { note: "F4", beats: 1, lyric: "I" },
      { note: "E4", beats: 1, lyric: "won" },
      { note: "E4", beats: 1, lyric: "der" },
      { note: "D4", beats: 1, lyric: "what" },
      { note: "D4", beats: 1, lyric: "you" },
      { note: "C4", beats: 2, lyric: "are" },
    ],
  },
  {
    id: "mary",
    title: "Mary Had a Little Lamb",
    bpm: 110,
    source: "builtin",
    melody: [
      { note: "E4", beats: 1, lyric: "Ma" },
      { note: "D4", beats: 1, lyric: "ry" },
      { note: "C4", beats: 1, lyric: "had" },
      { note: "D4", beats: 1, lyric: "a" },
      { note: "E4", beats: 1, lyric: "lit" },
      { note: "E4", beats: 1, lyric: "tle" },
      { note: "E4", beats: 2, lyric: "lamb" },
      { note: "D4", beats: 1, lyric: "lit" },
      { note: "D4", beats: 1, lyric: "tle" },
      { note: "D4", beats: 2, lyric: "lamb" },
      { note: "E4", beats: 1, lyric: "lit" },
      { note: "G4", beats: 1, lyric: "tle" },
      { note: "G4", beats: 2, lyric: "lamb" },
    ],
  },
  {
    id: "ode-to-joy",
    title: "Ode to Joy",
    bpm: 120,
    source: "builtin",
    melody: [
      { note: "E4", beats: 1, lyric: "Joy" },
      { note: "E4", beats: 1, lyric: "ful" },
      { note: "F4", beats: 1, lyric: "joy" },
      { note: "G4", beats: 1, lyric: "ful" },
      { note: "G4", beats: 1, lyric: "we" },
      { note: "F4", beats: 1, lyric: "a" },
      { note: "E4", beats: 1, lyric: "dore" },
      { note: "D4", beats: 1, lyric: "thee" },
      { note: "C4", beats: 1, lyric: "God" },
      { note: "C4", beats: 1, lyric: "of" },
      { note: "D4", beats: 1, lyric: "glo" },
      { note: "E4", beats: 1, lyric: "ry" },
      { note: "E4", beats: 1.5, lyric: "Lord" },
      { note: "D4", beats: 0.5, lyric: "of" },
      { note: "D4", beats: 2, lyric: "love" },
    ],
  },
];

/** Normalizes any song (beat-based or timestamped) into TimedNote[] sorted by startSec. */
export function getTimedNotes(song: Song): TimedNote[] {
  if (song.timedNotes && song.timedNotes.length > 0) {
    return song.timedNotes;
  }
  const secPerBeat = 60 / (song.bpm || 120);
  let acc = 0;
  return song.melody.map((n) => {
    const startSec = acc;
    const endSec = acc + n.beats * secPerBeat;
    acc = endSec;
    return {
      startSec,
      endSec,
      midi: noteToMidi(n.note),
      note: n.note,
      lyric: n.lyric,
    };
  });
}

export function songDuration(song: Song): number {
  if (song.durationSec && song.durationSec > 0) return song.durationSec;
  if (song.timedNotes && song.timedNotes.length > 0) {
    return song.timedNotes[song.timedNotes.length - 1].endSec;
  }
  const beats = song.melody.reduce((a, n) => a + n.beats, 0);
  return (beats / song.bpm) * 60;
}

export function noteAtTime(song: Song, t: number): { index: number; note: MelodyNote } {
  const timed = getTimedNotes(song);
  if (timed.length === 0) {
    return { index: -1, note: { note: "—", beats: 1, lyric: "" } };
  }
  for (let i = 0; i < timed.length; i++) {
    const n = timed[i];
    if (t >= n.startSec && t < n.endSec) {
      return {
        index: i,
        note: song.melody[i] ?? { note: n.note, beats: (n.endSec - n.startSec) * (song.bpm / 60), lyric: n.lyric },
      };
    }
    if (t < n.startSec) {
      // In a gap/rest before note i: show upcoming note as preview
      return {
        index: i,
        note: song.melody[i] ?? { note: n.note, beats: (n.endSec - n.startSec) * (song.bpm / 60), lyric: n.lyric },
      };
    }
  }
  const last = timed.length - 1;
  const ln = timed[last];
  return {
    index: last,
    note: song.melody[last] ?? { note: ln.note, beats: (ln.endSec - ln.startSec) * (song.bpm / 60), lyric: ln.lyric },
  };
}

export function lyricLineAtTime(
  song: Song,
  t: number,
  offsetSec = 0,
): { index: number; current: LyricLine | null; prev: LyricLine | null; next: LyricLine | null } {
  const lines = song.lyrics;
  if (!lines || lines.length === 0) {
    return { index: -1, current: null, prev: null, next: null };
  }
  const adj = t + (song.lyricOffsetSec ?? 0) + offsetSec;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (adj >= lines[i].startSec) active = i;
    else break;
  }
  if (active === -1) {
    return { index: -1, current: null, prev: null, next: lines[0] ?? null };
  }
  return {
    index: active,
    current: lines[active] ?? null,
    prev: active > 0 ? lines[active - 1] : null,
    next: active + 1 < lines.length ? lines[active + 1] : null,
  };
}
