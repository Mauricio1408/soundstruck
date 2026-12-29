// What this browser remembers, kept apart for each person: one entry per account, one for guests.
// Changes the cloud hasn't confirmed are listed in `unsaved`, so they wait for their owner's next
// visit and never reach anyone else.
//
// The older shared keys (soundstruck:history:v1, :lessons:done, :coach, :micMode) don't say whose
// data they hold. They are left untouched: never read, uploaded or deleted.

import { isRecord, newestFirst, type SessionRecord } from "./history";

/** An account's uid, or null for a guest. */
export type Owner = string | null;
export type MicMode = "headphones" | "speakers";

export interface LocalData {
  sessions: SessionRecord[];
  lessons: number[];
  coachId: string | null;
  micMode: MicMode | null;
  unsaved: {
    sessions: string[];
    /** Lesson id → ticked or unticked. */
    lessons: Record<string, boolean>;
    coachId: boolean;
    micMode: boolean;
  };
}

const MAX_SESSIONS = 100;

/** Entries the browser refused to store. They last until this tab closes. */
const tabOnly = new Map<string, string>();
const listeners = new Set<() => void>();
const announce = () => queueMicrotask(() => listeners.forEach((l) => l()));

/** Calls back after any change, including one made in another tab. */
export function onLocalChange(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Whether the account has everything, or some of it is only in this browser or this tab. */
export type SyncState = "saved" | "waiting" | "tab-only";

export function syncStateOf(owner: Owner): SyncState {
  if (owner === null) return "saved";
  const { sessions, lessons, coachId, micMode } = readLocal(owner).unsaved;
  if (!sessions.length && !Object.keys(lessons).length && !coachId && !micMode) return "saved";
  return tabOnly.has(localKey(owner)) ? "tab-only" : "waiting";
}

export const localKey = (owner: Owner) =>
  owner === null ? "soundstruck:v2:guest" : `soundstruck:v2:user:${owner}`;

const isNumber = (x: unknown): x is number => typeof x === "number";
const isString = (x: unknown): x is string => typeof x === "string";
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

export function readLocal(owner: Owner): LocalData {
  let d: Partial<LocalData> = {};
  try {
    const parsed: unknown = JSON.parse(
      tabOnly.get(localKey(owner)) ?? localStorage.getItem(localKey(owner)) ?? "{}",
    );
    if (parsed && typeof parsed === "object") d = parsed;
  } catch {
    /* storage unavailable or corrupt: start empty */
  }
  const u: Partial<LocalData["unsaved"]> = d.unsaved ?? {};
  return {
    sessions: list(d.sessions).filter(isRecord),
    lessons: list(d.lessons).filter(isNumber),
    coachId: isString(d.coachId) ? d.coachId : null,
    micMode: d.micMode === "speakers" || d.micMode === "headphones" ? d.micMode : null,
    unsaved: {
      sessions: list(u.sessions).filter(isString),
      lessons: { ...u.lessons },
      coachId: u.coachId === true,
      micMode: u.micMode === true,
    },
  };
}

/** Changes the stored copy, never a copy held in memory, so two open tabs don't undo each other. */
export function updateLocal(owner: Owner, change: (d: LocalData) => void): boolean {
  const d = readLocal(owner);
  change(d);
  const waiting = new Set(d.unsaved.sessions);
  d.sessions = d.sessions.filter((s, i) => i < MAX_SESSIONS || waiting.has(s.id));
  announce();
  try {
    localStorage.setItem(localKey(owner), JSON.stringify(d));
    tabOnly.delete(localKey(owner));
    return true;
  } catch {
    tabOnly.set(localKey(owner), JSON.stringify(d)); // storage full or unavailable
    return false;
  }
}

/** Moves guest work into the account that just signed in. It leaves the guest entry, so it moves once. */
export function claimGuestData(uid: string): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(localKey(null));
    if (!raw) return;
    const guest = readLocal(null);
    const before = tabOnly.get(localKey(uid));
    localStorage.removeItem(localKey(null));
    const moved = updateLocal(uid, (d) => {
      const known = new Set(d.sessions.map((s) => s.id));
      const added = guest.sessions.filter((s) => !known.has(s.id));
      d.sessions = [...added, ...d.sessions].sort(newestFirst);
      d.unsaved.sessions.push(...added.map((s) => s.id));
      d.lessons = [...new Set([...d.lessons, ...guest.lessons])];
      for (const id of guest.lessons) d.unsaved.lessons[id] = true;
      d.coachId ??= guest.coachId;
      d.micMode ??= guest.micMode;
    });
    if (!moved) {
      if (before === undefined) tabOnly.delete(localKey(uid));
      else tabOnly.set(localKey(uid), before);
      localStorage.setItem(localKey(null), raw);
    }
  } catch {
    /* storage unavailable: there is nothing to move */
  }
}
