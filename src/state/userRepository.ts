import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { loadHistory, type SessionRecord } from "./history";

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

export async function saveDoneLessons(uid: string, doneIds: number[]): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, "users", uid, "progress", "lessons"),
    { doneIds: doneIds.slice(0, 200), updatedAt: serverTimestamp() },
    { merge: true },
  );
}

/** Merge any pre-existing localStorage sessions into Firestore on sign-in. */
export async function mergeLocalSessionsToCloud(uid: string): Promise<SessionRecord[]> {
  const local = loadHistory();
  if (!db) return local;
  const cloud = await fetchUserSessions(uid);
  const cloudIds = new Set(cloud.map((s) => s.id));
  const missing = local.filter((s) => !cloudIds.has(s.id)).slice(0, 25);
  if (missing.length > 0) {
    const batch = writeBatch(db);
    for (const rec of missing) {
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
      if (typeof rec.lessonId === "number") payload.lessonId = rec.lessonId;
      batch.set(doc(db, "users", uid, "sessions", rec.id), payload);
    }
    await batch.commit();
  }
  const merged = [...cloud, ...missing].sort((a, b) => (a.at < b.at ? 1 : -1));
  return merged.slice(0, 100);
}
