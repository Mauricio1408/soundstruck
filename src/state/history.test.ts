import { describe, it, expect } from "vitest";
import {
  currentStreak,
  lastNDays,
  bestScore,
  type SessionRecord,
} from "./history";

function localIsoDaysAgo(now: Date, daysAgo: number): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12, 0, 0).toISOString();
}

function makeRecord(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: overrides.id ?? "s1",
    songId: overrides.songId ?? "song-1",
    coachId: overrides.coachId ?? "coach-1",
    score: overrides.score ?? 85,
    coverage: overrides.coverage ?? 1,
    tendencyCents: overrides.tendencyCents ?? 0,
    noteAccuracy: overrides.noteAccuracy ?? [1, 0.8],
    at: overrides.at ?? "2026-12-07T12:00:00.000Z",
  };
}

describe("history", () => {
  it("currentStreak counts consecutive days", () => {
    const now = new Date(2026, 11, 7, 15, 0, 0);
    const threeDays = [0, 1, 2].map((d) => makeRecord({ id: `d-${d}`, at: localIsoDaysAgo(now, d) }));
    expect(currentStreak(threeDays, now)).toBe(3);

    const onlyYesterday = [makeRecord({ id: "y", at: localIsoDaysAgo(now, 1) })];
    expect(currentStreak(onlyYesterday, now)).toBe(1);

    const withGap = [
      makeRecord({ id: "t", at: localIsoDaysAgo(now, 0) }),
      makeRecord({ id: "y", at: localIsoDaysAgo(now, 1) }),
      makeRecord({ id: "g", at: localIsoDaysAgo(now, 3) }),
    ];
    expect(currentStreak(withGap, now)).toBe(2);
  });

  it("lastNDays(7) returns 7 entries oldest-first with practised flags", () => {
    const now = new Date(2026, 11, 7, 15, 0, 0);
    const history = [
      makeRecord({ id: "a", at: localIsoDaysAgo(now, 0) }),
      makeRecord({ id: "b", at: localIsoDaysAgo(now, 2) }),
      makeRecord({ id: "c", at: localIsoDaysAgo(now, 6) }),
    ];
    const days = lastNDays(history, 7, now);
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.practised)).toEqual([true, false, false, false, true, false, true]);
  });

  it("bestScore returns highest score per song and null when none", () => {
    const history = [
      makeRecord({ id: "1", songId: "a", score: 70 }),
      makeRecord({ id: "2", songId: "a", score: 95 }),
      makeRecord({ id: "3", songId: "b", score: 80 }),
    ];
    expect(bestScore(history, "a")).toBe(95);
    expect(bestScore(history, "b")).toBe(80);
    expect(bestScore(history, "c")).toBeNull();
  });
});
