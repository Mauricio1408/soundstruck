import { describe, it, expect } from "vitest";
import {
  HISTORY_KEY,
  loadHistory,
  saveSession,
  getSession,
  currentStreak,
  lastNDays,
  bestScore,
  type SessionRecord,
} from "./history";

function makeStore(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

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
  it("round-trips saveSession and loadHistory", () => {
    const store = makeStore();
    const saved = saveSession(
      {
        id: "rec-1",
        songId: "twinkle",
        coachId: "aria",
        score: 92,
        coverage: 1,
        tendencyCents: -4,
        noteAccuracy: [1, 0.9],
        at: "2026-12-07T10:00:00.000Z",
      },
      store,
    );
    const loaded = loadHistory(store);
    expect(loaded).toEqual([saved]);
  });

  it("returns [] for corrupt JSON or non-array JSON", () => {
    expect(loadHistory(makeStore({ [HISTORY_KEY]: "{not-json" }))).toEqual([]);
    expect(loadHistory(makeStore({ [HISTORY_KEY]: JSON.stringify({ a: 1 }) }))).toEqual([]);
  });

  it("filters out invalid entries from stored array", () => {
    const valid = makeRecord({ id: "valid-1" });
    const store = makeStore({
      [HISTORY_KEY]: JSON.stringify([valid, null, { id: 123 }, { id: "bad", songId: "x" }]),
    });
    expect(loadHistory(store)).toEqual([valid]);
  });

  it("caps stored sessions at MAX_SESSIONS (100), newest first", () => {
    const store = makeStore();
    for (let i = 0; i < 105; i++) {
      saveSession(
        {
          id: `s-${i}`,
          songId: "song-1",
          coachId: "c1",
          score: 80,
          coverage: 1,
          tendencyCents: 0,
          noteAccuracy: [1],
          at: "2026-12-07T12:00:00.000Z",
        },
        store,
      );
    }
    const loaded = loadHistory(store);
    expect(loaded).toHaveLength(100);
    expect(loaded[0].id).toBe("s-104");
    expect(loaded[99].id).toBe("s-5");
  });

  it("getSession finds a session by id", () => {
    const store = makeStore();
    saveSession(makeRecord({ id: "find-me", score: 77 }), store);
    expect(getSession("find-me", store)?.score).toBe(77);
    expect(getSession("missing", store)).toBeUndefined();
  });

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
