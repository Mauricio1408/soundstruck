import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import type { SessionRecord } from "./history";
import { readLocal, updateLocal, type LocalData } from "./localData";

export interface UserProfileDoc {
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  coachId: string | null;
  micMode: "headphones" | "speakers";
}

export async function fetchUserProfile(uid: string): Promise<UserProfileDoc | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    displayName: typeof d.displayName === "string" ? d.displayName : null,
    email: typeof d.email === "string" ? d.email : null,
    photoURL: typeof d.photoURL === "string" ? d.photoURL : null,
    coachId: typeof d.coachId === "string" ? d.coachId : null,
    micMode: d.micMode === "speakers" ? "speakers" : "headphones",
  };
}

export async function upsertUserProfile(
  uid: string,
  partial: Partial<UserProfileDoc>,
): Promise<void> {
  if (!db) return;
  const ref = doc(db, "users", uid);
  const existing = await getDoc(ref);
  const base: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (!existing.exists()) {
    base.createdAt = serverTimestamp();
    base.displayName = partial.displayName ?? null;
    base.email = partial.email ?? null;
    base.photoURL = partial.photoURL ?? null;
    base.coachId = partial.coachId ?? null;
    base.micMode = partial.micMode ?? "headphones";
  } else {
    if ("displayName" in partial) base.displayName = partial.displayName ?? null;
    if ("email" in partial) base.email = partial.email ?? null;
    if ("photoURL" in partial) base.photoURL = partial.photoURL ?? null;
    if ("coachId" in partial) base.coachId = partial.coachId ?? null;
    if ("micMode" in partial) base.micMode = partial.micMode ?? "headphones";
  }
  await setDoc(ref, base, { merge: true });
}

export async function fetchUserSessions(uid: string): Promise<SessionRecord[]> {
  if (!db) return [];
  const q = query(
    collection(db, "users", uid, "sessions"),
    orderBy("at", "desc"),
    limit(100),
  );
  const snap = await getDocs(q);
  const out: SessionRecord[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    if (
      typeof d.id === "string" &&
      typeof d.songId === "string" &&
      typeof d.score === "number" &&
      typeof d.at === "string" &&
      Array.isArray(d.noteAccuracy)
    ) {
      out.push({
        id: d.id,
        songId: d.songId,
        lessonId: typeof d.lessonId === "number" ? d.lessonId : undefined,
        coachId: typeof d.coachId === "string" ? d.coachId : "nova",
        score: d.score,
        coverage: typeof d.coverage === "number" ? d.coverage : 0,
        tendencyCents: typeof d.tendencyCents === "number" ? d.tendencyCents : 0,
        noteAccuracy: d.noteAccuracy.filter((n: unknown): n is number => typeof n === "number"),
        at: d.at,
      });
    }
  });
  return out;
}

export async function saveUserSession(uid: string, rec: SessionRecord): Promise<void> {
  if (!db) return;
  const payload: Record<string, unknown> = {
    id: rec.id,
    songId: rec.songId.slice(0, 160),
    coachId: rec.coachId.slice(0, 40),
    score: Math.max(0, Math.min(100, rec.score)),
    coverage: Math.max(0, Math.min(1, rec.coverage)),
    tendencyCents: Math.max(-1200, Math.min(1200, rec.tendencyCents)),
    noteAccuracy: rec.noteAccuracy.slice(0, 2000),
    at: rec.at,
    createdAt: serverTimestamp(),
  };
  if (typeof rec.lessonId === "number") {
    payload.lessonId = rec.lessonId;
  }
  await setDoc(doc(db, "users", uid, "sessions", rec.id), payload);
}

export async function fetchDoneLessons(uid: string): Promise<number[]> {
  if (!db) return [];
  const snap = await getDoc(doc(db, "users", uid, "progress", "lessons"));
  if (!snap.exists()) return [];
  const ids = snap.data().doneIds;
  return Array.isArray(ids) ? ids.filter((x: unknown): x is number => typeof x === "number") : [];
}

/** Ticks or unticks one lesson, leaving the others in the account as they are. */
export async function saveLesson(uid: string, lessonId: number, done: boolean): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, "users", uid, "progress", "lessons"),
    {
      doneIds: done ? arrayUnion(lessonId) : arrayRemove(lessonId),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

// Each upload clears its own "unsaved" mark only once the cloud has confirmed it.

export async function uploadSession(uid: string, rec: SessionRecord): Promise<void> {
  if (!db) return;
  try {
    await saveUserSession(uid, rec);
  } catch (e) {
    // Saved sessions can't be overwritten, so a refusal can mean it already arrived.
    if (!(await getDoc(doc(db, "users", uid, "sessions", rec.id))).exists()) throw e;
  }
  updateLocal(uid, (d) => {
    d.unsaved.sessions = d.unsaved.sessions.filter((id) => id !== rec.id);
  });
}

export async function uploadLesson(uid: string, lessonId: number, done: boolean): Promise<void> {
  if (!db) return;
  await saveLesson(uid, lessonId, done);
  updateLocal(uid, (d) => {
    if (d.unsaved.lessons[lessonId] === done) delete d.unsaved.lessons[lessonId];
  });
}

export async function uploadSetting<K extends "coachId" | "micMode">(
  uid: string,
  name: K,
  value: LocalData[K],
): Promise<void> {
  if (!db) return;
  await upsertUserProfile(uid, { [name]: value });
  updateLocal(uid, (d) => {
    if (d[name] === value) d.unsaved[name] = false;
  });
}

/** Sends everything still waiting on this browser. Whatever fails keeps waiting. */
export async function uploadUnsaved(uid: string): Promise<void> {
  const { sessions, coachId, micMode, unsaved } = readLocal(uid);
  const waiting = new Set(unsaved.sessions);
  await Promise.allSettled([
    ...sessions.filter((s) => waiting.has(s.id)).map((s) => uploadSession(uid, s)),
    ...Object.entries(unsaved.lessons).map(([id, done]) => uploadLesson(uid, Number(id), done)),
    (async () => {
      if (unsaved.coachId) await uploadSetting(uid, "coachId", coachId);
      if (unsaved.micMode) await uploadSetting(uid, "micMode", micMode);
    })(),
  ]);
}
