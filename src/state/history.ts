// Session history and streaks, kept in localStorage. Every read is defensive:
// corrupt or old-format data falls back to an empty history instead of crashing the app.

export const HISTORY_KEY = "soundstruck:history:v1";
const MAX_SESSIONS = 100;

export interface SessionRecord {
  id: string;
  songId: string;
  lessonId?: number;
  coachId: string;
  score: number;
  coverage: number;
  tendencyCents: number;
  /** Per-note accuracy 0..1, in melody order, for the results chart. */
  noteAccuracy: number[];
  /** ISO timestamp. */
  at: string;
}

type Store = Pick<Storage, "getItem" | "setItem">;

function storage(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // Safari private mode, sandboxed iframes
  }
}

function isRecord(x: unknown): x is SessionRecord {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.songId === "string" &&
    typeof r.score === "number" &&
    typeof r.at === "string" &&
    Array.isArray(r.noteAccuracy)
  );
}

export function loadHistory(store: Store | null = storage()): SessionRecord[] {
  if (!store) return [];
  try {
    const raw = store.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isRecord) : [];
  } catch {
    return [];
  }
}

export function saveSession(
  rec: Omit<SessionRecord, "id" | "at"> & Partial<Pick<SessionRecord, "id" | "at">>,
  store: Store | null = storage(),
): SessionRecord {
  const full: SessionRecord = {
    ...rec,
    id: rec.id ?? (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    at: rec.at ?? new Date().toISOString(),
  };
  if (store) {
    const next = [full, ...loadHistory(store)].slice(0, MAX_SESSIONS);
    try {
      store.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      /* quota exceeded: keep the in-memory record anyway */
    }
  }
  return full;
}

export function getSession(id: string, store: Store | null = storage()): SessionRecord | undefined {
  return loadHistory(store).find((s) => s.id === id);
}

/** Local calendar day key, e.g. "2026-12-07". */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Consecutive days with at least one session, ending today (or yesterday, so the streak
 * doesn't look broken before you've practised today).
 */
export function currentStreak(history: SessionRecord[], now = new Date()): number {
  const days = new Set(history.map((s) => dayKey(new Date(s.at))));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Practised or not for each of the last `n` days, oldest first (for the streak dots). */
export function lastNDays(history: SessionRecord[], n = 7, now = new Date()): { day: string; practised: boolean }[] {
  const days = new Set(history.map((s) => dayKey(new Date(s.at))));
  const out: { day: string; practised: boolean }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    out.push({ day: dayKey(d), practised: days.has(dayKey(d)) });
  }
  return out;
}

export function bestScore(history: SessionRecord[], songId: string): number | null {
  const s = history.filter((h) => h.songId === songId).map((h) => h.score);
  return s.length ? Math.max(...s) : null;
}
