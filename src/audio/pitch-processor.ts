// AudioWorklet processor: buffers mic samples off the main thread, runs YIN every hop,
// and posts { hz, clarity, rms } frames back to the page.
// Loaded through Vite's `?worker&url` import, which bundles the yin import into one file.
import { createYin } from "./yin";

const FRAME = 2048;
const HOP = 512; // ~94 frames/s at 48 kHz

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

class PitchProcessor extends AudioWorkletProcessor {
  private ring = new Float32Array(FRAME);
  private frame = new Float32Array(FRAME);
  private write = 0;
  private sinceLast = 0;
  private detect = createYin(sampleRate, FRAME);

  process(inputs: Float32Array[][]): boolean {
    const ch = inputs[0]?.[0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.ring[this.write] = ch[i];
      this.write = (this.write + 1) % FRAME;
    }
    this.sinceLast += ch.length;
    if (this.sinceLast >= HOP) {
      this.sinceLast = 0;
      // Unroll the ring so the oldest sample is first.
      const tail = FRAME - this.write;
      this.frame.set(this.ring.subarray(this.write), 0);
      this.frame.set(this.ring.subarray(0, this.write), tail);
      this.port.postMessage(this.detect(this.frame));
    }
    return true;
  }
}

registerProcessor("soundstruck-pitch", PitchProcessor);
