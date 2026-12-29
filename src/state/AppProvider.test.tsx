// @vitest-environment jsdom
// Shared-browser behaviour, run against an in-memory stand-in for Firebase. Everyone here is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Data = Record<string, any>;
type FakeUser = { uid: string; displayName: string; email: string; photoURL: null };

const fake = vi.hoisted(() => ({
  docs: new Map<string, any>(),
  listeners: new Set<(u: any) => void>(),
  user: null as any,
  online: true,
  /** Reads under this uid wait for the promise. */
  slow: new Map<string, Promise<void>>(),
}));

vi.mock("../lib/firebase", () => ({ app: {}, auth: {}, db: {}, googleProvider: {}, isFirebaseConfigured: true }));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_a: unknown, cb: (u: any) => void) => {
    fake.listeners.add(cb);
    queueMicrotask(() => cb(fake.user));
    return () => fake.listeners.delete(cb);
  },
  getRedirectResult: async () => null,
  signOut: async () => {
    fake.user = null;
    fake.listeners.forEach((l) => l(null));
  },
}));

vi.mock("firebase/firestore", () => {
  const ownerOf = (path: string) => path.split("/")[1];
  const read = async (path: string) => {
    const reader = fake.user?.uid;
    await fake.slow.get(ownerOf(path));
    if (!fake.online) throw new Error("offline");
    if (reader !== ownerOf(path)) throw new Error("permission-denied");
  };
  const write = async (path: string, data: any, merge?: boolean) => {
    if (!fake.online) throw new Error("offline");
    if (fake.user?.uid !== ownerOf(path)) throw new Error("permission-denied");
    // firestore.rules: sessions can be created but never updated
    if (path.includes("/sessions/") && fake.docs.has(path)) throw new Error("permission-denied");
    const before = fake.docs.get(path) ?? {};
    const next: any = merge ? { ...before } : {};
    for (const [k, v] of Object.entries<any>(data)) {
      if (v?.op === "union") next[k] = [...new Set([...(before[k] ?? []), ...v.items])];
      else if (v?.op === "remove") next[k] = (before[k] ?? []).filter((x: any) => !v.items.includes(x));
      else next[k] = v;
    }
    fake.docs.set(path, next);
  };
  const snap = (path: string) => ({ exists: () => fake.docs.has(path), data: () => fake.docs.get(path) });
  return {
    doc: (_db: unknown, ...p: string[]) => p.join("/"),
    collection: (_db: unknown, ...p: string[]) => p.join("/"),
    query: (path: string) => path,
    orderBy: () => null,
    limit: () => null,
    serverTimestamp: () => "now",
    arrayUnion: (...items: any[]) => ({ op: "union", items }),
    arrayRemove: (...items: any[]) => ({ op: "remove", items }),
    getDoc: async (path: string) => {
      await read(path);
      return snap(path);
    },
    getDocs: async (path: string) => {
      await read(path);
      const rows = [...fake.docs.keys()].filter((k) => k.startsWith(`${path}/`)).map(snap);
      rows.sort((a, b) => (a.data().at < b.data().at ? 1 : -1));
      return rows.slice(0, 100);
    },
    setDoc: (path: string, data: any, o?: { merge?: boolean }) => write(path, data, o?.merge),
    writeBatch: () => {
      const ops: [string, any][] = [];
      return {
        set: (path: string, data: any) => ops.push([path, data]),
        commit: async () => {
          for (const [p, d] of ops) await write(p, d);
        },
      };
    },
  };
});

vi.mock("../audio/usePitch", () => ({ usePitch: () => ({ start: async () => true, stream: null }) }));
vi.mock("../audio/useMedia", () => ({ useMedia: () => ({ recordedUrl: null, recordedMime: "" }) }));

import { ResultsScreen } from "../features/results/ResultsScreen";
import { AppProvider, useApp, type AppContextValue } from "./AppProvider";
import { AuthProvider, useAuth } from "./AuthProvider";

(globalThis as Data).IS_REACT_ACT_ENVIRONMENT = true;

const ana: FakeUser = { uid: "ana", displayName: "Ana Test", email: "ana@example.com", photoURL: null };
// Only for tests with blocked storage: refused entries stay in memory for the whole run.
const cleo: FakeUser = { uid: "cleo", displayName: "Cleo Test", email: "cleo@example.com", photoURL: null };
const dina: FakeUser = { uid: "dina", displayName: "Dina Test", email: "dina@example.com", photoURL: null };
const ben: FakeUser = { uid: "ben", displayName: "Ben Test", email: "ben@example.com", photoURL: null };

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const cloudSessions = (uid: string) =>
  [...fake.docs.keys()].filter((k) => k.startsWith(`users/${uid}/sessions/`)).map((k) => k.split("/")[3]).sort();
const cloudLessons = (uid: string) => fake.docs.get(`users/${uid}/progress/lessons`)?.doneIds ?? [];
const take = (id: string, at = "2026-12-20T10:00:00.000Z") => ({
  id, at, songId: "twinkle", coachId: "nova", score: 70, coverage: 1, tendencyCents: 0, noteAccuracy: [1],
});

class Tab {
  app!: AppContextValue;
  auth!: ReturnType<typeof useAuth>;
  el = document.createElement("div");
  root: Root = createRoot(this.el);
  async open(path = "/", state?: unknown) {
    const Probe = () => {
      this.app = useApp();
      this.auth = useAuth();
      return null;
    };
    await act(async () =>
      this.root.render(
        <MemoryRouter initialEntries={[{ pathname: path, state }]}>
          <AuthProvider>
            <AppProvider>
              <Probe />
              <Routes>
                <Route path="/results/:id" element={<ResultsScreen />} />
                <Route path="*" element={null} />
              </Routes>
            </AppProvider>
          </AuthProvider>
        </MemoryRouter>,
      ),
    );
    await flush();
    return this;
  }
  async close() {
    await act(async () => this.root.unmount());
  }
  ids = () => this.app.history.map((s) => s.id).sort();
  lessons = () => [...this.app.doneLessons].sort();
}

let tabs: Tab[] = [];
const openTab = async (path?: string, state?: unknown) => {
  const t = new Tab();
  tabs.push(t);
  return t.open(path, state);
};
async function signIn(u: FakeUser | null) {
  await act(async () => {
    fake.user = u;
    fake.listeners.forEach((l) => l(u));
  });
  await flush();
}
async function practise(t: Tab, id: string) {
  await act(async () => {
    t.app.recordSession(take(id));
    t.app.toggleLessonDone(3);
    t.app.setCoachId("ember");
    t.app.setMicMode("speakers");
    t.app.addCustomSong({ ...t.app.allSongs[0], id: `custom-${id}`, title: "Private song" });
  });
  await flush();
}
function expectNothingOfAna(t: Tab) {
  expect(t.ids()).toEqual([]);
  expect(t.lessons()).toEqual([]);
  expect(t.app.coachId).toBeNull();
  expect(t.app.micMode).toBe("headphones");
  expect(t.app.allSongs.some((s) => s.id.startsWith("custom-"))).toBe(false);
  expect(cloudSessions("ben")).toEqual([]);
  expect(cloudLessons("ben")).toEqual([]);
}

beforeEach(() => {
  localStorage.clear();
  fake.docs.clear();
  fake.listeners.clear();
  fake.slow.clear();
  fake.user = null;
  fake.online = true;
  tabs = [];
});
afterEach(async () => {
  for (const t of tabs) await t.close();
});

describe("two people on one browser", () => {
  it("gives Ben nothing of Ana's after she signs out", async () => {
    const t = await openTab();
    await signIn(ana);
    await practise(t, "a1");
    await act(async () => t.auth.signOut());
    await flush();
    expect(t.ids()).toEqual([]);
    await signIn(ben);
    expectNothingOfAna(t);
    await act(async () => t.app.toggleLessonDone(5));
    await flush();
    expect(cloudLessons("ben")).toEqual([5]);
  });

  it("gives Ben nothing when Ana's sign-in just expires", async () => {
    const t = await openTab();
    await signIn(ana);
    await practise(t, "a1");
    await signIn(null);
    await signIn(ben);
    expectNothingOfAna(t);
  });

  it("gives Ben nothing when he signs in directly over Ana", async () => {
    const t = await openTab();
    await signIn(ana);
    await practise(t, "a1");
    await signIn(ben);
    expectNothingOfAna(t);
  });

  it("gives Ben nothing when Ana closed the tab without signing out", async () => {
    const first = await openTab();
    await signIn(ana);
    await practise(first, "a1");
    await first.close();
    tabs = [];
    fake.user = ben;
    expectNothingOfAna(await openTab());
  });

  it("switches a second open tab too", async () => {
    const one = await openTab();
    const two = await openTab();
    await signIn(ana);
    await practise(one, "a1");
    await practise(two, "a2");
    await signIn(ben);
    expectNothingOfAna(one);
    expectNothingOfAna(two);
    expect(cloudSessions("ana")).toEqual(["a1", "a2"]);
  });

  it("does not show Ana's result to Ben from the browser's page history", async () => {
    fake.user = ben;
    const t = await openTab("/results/a1", { session: take("a1"), owner: "ana" });
    expect(t.el.textContent).toContain("Session not found");
  });

  it("ignores a slow load for Ana that finishes after Ben signs in", async () => {
    fake.docs.set("users/ana", { coachId: "ember", micMode: "speakers" });
    fake.docs.set("users/ana/sessions/a1", take("a1"));
    fake.docs.set("users/ana/progress/lessons", { doneIds: [3] });
    let release = () => {};
    fake.slow.set("ana", new Promise<void>((r) => (release = r)));
    const t = await openTab();
    await signIn(ana);
    await signIn(ben);
    await act(async () => release());
    await flush();
    expectNothingOfAna(t);
  });
});

describe("coming back", () => {
  it("gives Ana everything back, on a clean browser too", async () => {
    const t = await openTab();
    await signIn(ana);
    await practise(t, "a1");
    await signIn(ben);
    localStorage.clear();
    await signIn(ana);
    expect(t.ids()).toEqual(["a1"]);
    expect(t.lessons()).toEqual([3]);
    expect(t.app.coachId).toBe("ember");
    expect(t.app.micMode).toBe("speakers");
  });

  it("holds Ana's unsaved work for her and uploads it when she returns", async () => {
    fake.docs.set("users/ana/progress/lessons", { doneIds: [1, 7] });
    const t = await openTab();
    await signIn(ana);
    fake.online = false;
    await practise(t, "a1");
    await act(async () => t.app.toggleLessonDone(7));
    await flush();
    expect(cloudSessions("ana")).toEqual([]);
    fake.online = true;
    await signIn(ben);
    expectNothingOfAna(t);
    expect(cloudSessions("ana")).toEqual([]);
    await signIn(ana);
    expect(t.ids()).toEqual(["a1"]);
    expect(t.lessons()).toEqual([1, 3]);
    expect(cloudSessions("ana")).toEqual(["a1"]);
    expect([...cloudLessons("ana")].sort()).toEqual([1, 3]);
    expect(fake.docs.get("users/ana")).toMatchObject({ coachId: "ember", micMode: "speakers" });
  });

  it("uploads more than 25 unsaved sessions, even if one already arrived", async () => {
    const t = await openTab();
    await signIn(ana);
    fake.online = false;
    await act(async () => {
      for (let i = 0; i < 40; i++) t.app.recordSession(take(`a${i}`));
    });
    await flush();
    fake.online = true;
    fake.docs.set("users/ana/sessions/a0", take("a0"));
    await signIn(null);
    await signIn(ana);
    expect(cloudSessions("ana")).toHaveLength(40);
    expect(t.ids()).toHaveLength(40);
  });
});

describe("awkward moments", () => {
  it("keeps a change made while the account is still loading", async () => {
    fake.docs.set("users/ana", { coachId: "nova", micMode: "headphones" });
    fake.docs.set("users/ana/progress/lessons", { doneIds: [1, 7] });
    const t = await openTab();
    await signIn(ana);
    await signIn(null);
    localStorage.clear();
    const stale = { lessons: { doneIds: [1, 7] }, user: { coachId: "nova", micMode: "headphones" } };
    let release = () => {};
    fake.slow.set("ana", new Promise<void>((r) => (release = r)));
    await signIn(ana);
    await act(async () => {
      t.app.toggleLessonDone(3);
      t.app.setCoachId("ember");
    });
    // The load answers with what the account held before the change.
    fake.docs.set("users/ana/progress/lessons", stale.lessons);
    fake.docs.set("users/ana", stale.user);
    await act(async () => release());
    await flush();
    expect(t.lessons()).toEqual([1, 3, 7]);
    expect(t.app.coachId).toBe("ember");
  });

  it("still saves to the account when browser storage is blocked", async () => {
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const t = await openTab();
    await signIn(cleo);
    await practise(t, "c1");
    expect(t.ids()).toEqual(["c1"]);
    expect(cloudSessions("cleo")).toEqual(["c1"]);
    expect(cloudLessons("cleo")).toEqual([3]);
    expect(fake.docs.get("users/cleo")).toMatchObject({ coachId: "ember", micMode: "speakers" });
    expect(t.app.syncState).toBe("saved");
    blocked.mockRestore();
    await signIn(ben);
    expectNothingOfAna(t);
  });
});

describe("telling people their practice isn't in their account", () => {
  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const retry = (t: Tab) =>
    [...t.el.querySelectorAll("button")].find((b) => b.textContent === "Try again");
  afterEach(() => void vi.useRealTimers());

  it("speaks up after a failed save, and goes away once a retry works", async () => {
    fake.user = ana;
    const t = await openTab("/results/a1", { session: take("a1"), owner: "ana" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fake.online = false;
    await act(async () => t.app.recordSession(take("a1")));
    await pass(1000);
    expect(retry(t)).toBeUndefined();
    await pass(5000);
    expect(t.el.textContent).toContain("safe in this browser");
    await act(async () => retry(t)!.click());
    await pass(100);
    expect(retry(t)).toBeDefined();
    fake.online = true;
    await act(async () => retry(t)!.click());
    await pass(100);
    expect(cloudSessions("ana")).toEqual(["a1"]);
    expect(t.app.syncState).toBe("saved");
    expect(retry(t)).toBeUndefined();
  });

  it("stays quiet when saving works", async () => {
    fake.user = ana;
    const t = await openTab("/results/a1", { session: take("a1"), owner: "ana" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await act(async () => t.app.recordSession(take("a1")));
    await pass(10000);
    expect(retry(t)).toBeUndefined();
  });

  it("uploads by itself when the connection returns", async () => {
    const t = await openTab();
    await signIn(ana);
    fake.online = false;
    await practise(t, "a1");
    expect(t.app.syncState).toBe("waiting");
    fake.online = true;
    await act(async () => void window.dispatchEvent(new Event("online")));
    await flush();
    expect(t.app.syncState).toBe("saved");
    expect(cloudSessions("ana")).toEqual(["a1"]);
  });

  it("can still retry when neither the browser nor the account took it", async () => {
    const t = await openTab();
    await signIn(dina);
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    fake.online = false;
    await practise(t, "d1");
    expect(t.app.syncState).toBe("tab-only");
    fake.online = true;
    await act(async () => t.app.retrySync());
    blocked.mockRestore();
    expect(t.app.syncState).toBe("saved");
    expect(cloudSessions("dina")).toEqual(["d1"]);
    expect(cloudLessons("dina")).toEqual([3]);
  });
});

describe("practice before signing in", () => {
  it("moves guest work into the account once, and only that account", async () => {
    const t = await openTab();
    await act(async () => {
      t.app.recordSession(take("g1"));
      t.app.toggleLessonDone(2);
      t.app.setCoachId("fern");
    });
    await signIn(ana);
    expect(t.ids()).toEqual(["g1"]);
    expect(t.lessons()).toEqual([2]);
    expect(t.app.coachId).toBe("fern");
    expect(cloudSessions("ana")).toEqual(["g1"]);
    expect(cloudLessons("ana")).toEqual([2]);
    await signIn(null);
    expect(t.ids()).toEqual([]);
    await signIn(ben);
    expectNothingOfAna(t);
  });
});

describe("data saved before owners were recorded", () => {
  it("is never shown or uploaded, and never deleted", async () => {
    const old = {
      "soundstruck:history:v1": JSON.stringify([take("old1")]),
      "soundstruck:lessons:done": "[4]",
      "soundstruck:coach": "ember",
      "soundstruck:micMode": "speakers",
    };
    Object.entries(old).forEach(([k, v]) => localStorage.setItem(k, v));
    const t = await openTab();
    await signIn(ben);
    expectNothingOfAna(t);
    Object.entries(old).forEach(([k, v]) => expect(localStorage.getItem(k)).toBe(v));
  });
});
