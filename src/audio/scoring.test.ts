import { describe, it, expect } from "vitest";
import type { Song } from "../content/songs";
import {
  cents,
  foldedCents,
  verdict,
  createScorer,
  HIT_CENTS,
  CLOSE_CENTS,
  MIN_CLARITY,
} from "./scoring";

const FIXTURE_SONG: Song = {
  id: "fixture",
  title: "Fixture",
  artist: "Test",
  bpm: 60,
  key: "A4",
  melody: [
    { note: "A4", beats: 1 },
    { note: "C5", beats: 1 },
    { note: "A4", beats: 2 },
  ],
};

// Equal-temperament frequencies matching noteToFreq("A4") and noteToFreq("C5")
const A4_HZ = 440;
const C5_HZ = 440 * Math.pow(2, 3 / 12);

describe("cents", () => {
  it("returns 0 for identical frequencies", () => {
    expect(cents(440, 440)).toBe(0);
  });

  it("returns approximately +100 for one semitone sharp (466.16 vs 440)", () => {
    expect(cents(466.16, 440)).toBeCloseTo(100, 1);
  });
});

describe("foldedCents", () => {
  it("folds an octave low (220 vs 440) to ~0", () => {
    expect(foldedCents(220, 440)).toBeCloseTo(0, 5);
  });

  it("returns a small positive value for 445 vs 440", () => {
    const c = foldedCents(445, 440);
    expect(c).toBeGreaterThan(0);
    expect(c).toBeLessThan(25);
  });
});

describe("verdict", () => {
  it("returns silent when hz <= 0 or clarity < MIN_CLARITY", () => {
    expect(verdict(0, 440, 1)).toBe("silent");
    expect(verdict(440, 440, MIN_CLARITY - 0.01)).toBe("silent");
  });

  it("classifies hit, close, and miss boundaries", () => {
    // A hair inside each edge: exactly-on-the-edge values drift past it in floating point.
    const atHitEdge = 440 * Math.pow(2, (HIT_CENTS - 0.01) / 1200);
    const atCloseEdge = 440 * Math.pow(2, (CLOSE_CENTS - 0.01) / 1200);
    const beyondClose = 440 * Math.pow(2, (CLOSE_CENTS + 5) / 1200);

    expect(verdict(atHitEdge, 440, 1)).toBe("hit");
    expect(verdict(atCloseEdge, 440, 1)).toBe("close");
    expect(verdict(beyondClose, 440, 1)).toBe("miss");
  });
});

describe("createScorer", () => {
  function runSong(fn: (t: number) => { hz: number; clarity: number }) {
    const scorer = createScorer(FIXTURE_SONG);
    for (let i = 0; i < 400; i++) {
      const t = i * 0.01;
      const { hz, clarity } = fn(t);
      scorer.push(t, hz, clarity);
    }
    return scorer.result();
  }

  it("scores 100 with coverage 1 when singing perfect target", () => {
    const res = runSong((t) => ({
      hz: t >= 1 && t < 2 ? C5_HZ : A4_HZ,
      clarity: 0.95,
    }));
    expect(res.score).toBe(100);
    expect(res.coverage).toBe(1);
  });

  it("still scores 100 when singing an octave low", () => {
    const res = runSong((t) => ({
      hz: (t >= 1 && t < 2 ? C5_HZ : A4_HZ) / 2,
      clarity: 0.95,
    }));
    expect(res.score).toBe(100);
  });

  it("scores 0 when silent the whole time", () => {
    const res = runSong(() => ({ hz: 0, clarity: 0 }));
    expect(res.score).toBe(0);
  });

  it("scores ~33 with coverage 1/3 when singing only the first note", () => {
    const res = runSong((t) =>
      t < 1 ? { hz: A4_HZ, clarity: 0.95 } : { hz: 0, clarity: 0 },
    );
    expect(res.coverage).toBeCloseTo(1 / 3, 5);
    expect(res.score).toBe(33);
  });

  it("reports tendencyCents ≈ -30 and score 100 when consistently 30 cents flat", () => {
    const flatFactor = Math.pow(2, -30 / 1200);
    const res = runSong((t) => ({
      hz: (t >= 1 && t < 2 ? C5_HZ : A4_HZ) * flatFactor,
      clarity: 0.95,
    }));
    expect(res.tendencyCents).toBe(-30);
    expect(res.score).toBe(100);
  });

  it("returns index -1 when t is past the end of the song", () => {
    const scorer = createScorer(FIXTURE_SONG);
    const out = scorer.push(4.0, A4_HZ, 0.95);
    expect(out.index).toBe(-1);
  });
});
