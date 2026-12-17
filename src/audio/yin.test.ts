import { describe, it, expect } from "vitest";
import { createYin } from "./yin";

function sine(hz: number, sr = 48000, n = 2048, amp = 0.5): Float32Array {
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    buf[i] = amp * Math.sin((2 * Math.PI * hz * i) / sr);
  }
  return buf;
}

function sawtooth(hz: number, sr = 48000, n = 2048, amp = 0.5): Float32Array {
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const phase = ((hz * i) / sr) % 1;
    buf[i] = amp * (2 * phase - 1);
  }
  return buf;
}

function centsOff(detected: number, target: number): number {
  return 1200 * Math.log2(detected / target);
}

describe("createYin", () => {
  const sr = 48000;
  const n = 2048;

  it("detects 440 Hz within ±5 cents", () => {
    const detect = createYin(sr, n);
    const res = detect(sine(440, sr, n));
    expect(Math.abs(centsOff(res.hz, 440))).toBeLessThanOrEqual(5);
  });

  it("detects 110 Hz and 880 Hz within ±5 cents", () => {
    const detect = createYin(sr, n);
    const low = detect(sine(110, sr, n));
    const high = detect(sine(880, sr, n));
    expect(Math.abs(centsOff(low.hz, 110))).toBeLessThanOrEqual(5);
    expect(Math.abs(centsOff(high.hz, 880))).toBeLessThanOrEqual(5);
  });

  it("detects harmonic-rich 220 Hz sawtooth at 220 Hz, not 440 Hz (±10 cents)", () => {
    const detect = createYin(sr, n);
    const res = detect(sawtooth(220, sr, n));
    expect(Math.abs(centsOff(res.hz, 220))).toBeLessThanOrEqual(10);
  });

  it("returns hz 0 for silence (zeros)", () => {
    const detect = createYin(sr, n);
    const res = detect(new Float32Array(n));
    expect(res.hz).toBe(0);
  });

  it("returns hz 0 for quiet sine below silenceRms", () => {
    const detect = createYin(sr, n);
    const res = detect(sine(440, sr, n, 0.001));
    expect(res.hz).toBe(0);
  });

  it("returns hz 0 or clarity < 0.8 for white noise", () => {
    const detect = createYin(sr, n);
    const buf = new Float32Array(n);
    let seed = 123456789;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      buf[i] = ((seed / 0xffffffff) * 2 - 1) * 0.3;
    }
    const res = detect(buf);
    expect(res.hz === 0 || res.clarity < 0.8).toBe(true);
  });

  it("reports clarity > 0.9 for a pure sine", () => {
    const detect = createYin(sr, n);
    const res = detect(sine(440, sr, n));
    expect(res.clarity).toBeGreaterThan(0.9);
  });
});
