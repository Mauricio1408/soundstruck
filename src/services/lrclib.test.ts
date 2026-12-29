import { describe, expect, it } from "vitest";
import { parseLrc } from "./lrclib";

describe("parseLrc", () => {
  it("parses standard line-synced LRC timestamps in chronological order", () => {
    const lrc = `
[ti:Demo]
[00:12.50]Second line
[00:05.00]First line
[00:20.00]Final line
`;
    const lines = parseLrc(lrc, 30);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toEqual({ startSec: 5, endSec: 12.5, text: "First line", words: undefined });
    expect(lines[1]).toEqual({ startSec: 12.5, endSec: 20, text: "Second line", words: undefined });
    expect(lines[2]).toEqual({ startSec: 20, endSec: 30, text: "Final line", words: undefined });
  });

  it("parses Enhanced LRC inline word timestamps", () => {
    const lrc = `[00:10.00]<00:10.00>Hello <00:10.60>world <00:11.20>today`;
    const lines = parseLrc(lrc, 15);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toBe("Hello world today");
    expect(lines[0].words).toHaveLength(3);
    expect(lines[0].words?.[0]).toEqual({ startSec: 10, endSec: 10.6, text: "Hello" });
    expect(lines[0].words?.[2]).toEqual({ startSec: 11.2, endSec: 15, text: "today" });
  });
});
