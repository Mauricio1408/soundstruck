// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newSession } from "./history";
import { claimGuestData, localKey, readLocal, updateLocal } from "./localData";

const take = (id: string) =>
  newSession({
    id, songId: "twinkle", coachId: "nova", score: 80, coverage: 1, tendencyCents: 0,
    noteAccuracy: [1], at: "2026-12-07T12:00:00.000Z",
  });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("localData", () => {
  it("round-trips one person's data and keeps it from everyone else", () => {
    updateLocal("ana", (d) => d.sessions.push(take("a1")));
    expect(readLocal("ana").sessions).toEqual([take("a1")]);
    expect(readLocal("ben").sessions).toEqual([]);
    expect(readLocal(null).sessions).toEqual([]);
    expect(localKey("guest")).not.toBe(localKey(null));
  });

  it("falls back to empty on corrupt data and drops invalid entries", () => {
    for (const bad of ["{not-json", "null", "[]", '"x"', '{"sessions":5,"unsaved":7}']) {
      localStorage.setItem(localKey("ana"), bad);
      expect(readLocal("ana")).toEqual(readLocal("nobody"));
    }
    localStorage.setItem(
      localKey("ana"),
      JSON.stringify({ sessions: [take("ok"), null, { id: 123 }, { id: "bad", songId: "x" }] }),
    );
    expect(readLocal("ana").sessions).toEqual([take("ok")]);
  });

  it("keeps the newest 100 sessions, plus any the account hasn't received", () => {
    updateLocal("ana", (d) => {
      d.sessions.push(take("waiting"));
      d.unsaved.sessions.push("waiting");
    });
    for (let i = 0; i < 105; i++) updateLocal("ana", (d) => d.sessions.unshift(take(`s-${i}`)));
    const ids = readLocal("ana").sessions.map((s) => s.id);
    expect(ids).toHaveLength(101);
    expect(ids[0]).toBe("s-104");
    expect(ids[100]).toBe("waiting");
  });

  it("puts guest work back if it can't be moved", () => {
    updateLocal(null, (d) => d.sessions.push(take("g1")));
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k, v) {
      if (k === localKey("ana")) throw new Error("full");
      real.call(this, k, v);
    });
    claimGuestData("ana");
    expect(readLocal(null).sessions).toEqual([take("g1")]);
    expect(readLocal("ana").sessions).toEqual([]);
  });
});
