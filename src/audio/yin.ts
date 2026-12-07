// YIN fundamental-frequency estimator (de Cheveigné & Kawahara, 2002).
// Pure and allocation-free per call, so it runs inside the AudioWorklet and in unit tests.

export interface PitchFrame {
  /** Detected fundamental in Hz, 0 when unvoiced or silent. */
  hz: number;
  /** 0..1 confidence (1 - aperiodicity at the chosen lag). */
  clarity: number;
  /** Root-mean-square level of the frame, 0..1. */
  rms: number;
}

export interface YinOptions {
  /** Lowest pitch to look for. Default 70 Hz (low bass). */
  minHz?: number;
  /** Highest pitch to look for. Default 1100 Hz (soprano C6). */
  maxHz?: number;
  /** Absolute threshold on the normalised difference. Default 0.15. */
  threshold?: number;
  /** Frames quieter than this RMS are treated as silence. Default 0.01. */
  silenceRms?: number;
}

/**
 * Builds a detector for a fixed frame size. The returned function reuses one scratch buffer.
 * The frame must hold at least `window + tauMax` samples, where window = frameSize / 2.
 */
export function createYin(sampleRate: number, frameSize: number, opts: YinOptions = {}) {
  const { minHz = 70, maxHz = 1100, threshold = 0.15, silenceRms = 0.01 } = opts;
  const window = Math.floor(frameSize / 2);
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  const tauMax = Math.min(frameSize - window - 1, Math.ceil(sampleRate / minHz));
  const d = new Float32Array(tauMax + 2);

  return function detect(buf: Float32Array): PitchFrame {
    let sumSq = 0;
    for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
    const rms = Math.sqrt(sumSq / buf.length);
    if (rms < silenceRms) return { hz: 0, clarity: 0, rms };

    // Step 2: difference function d(tau).
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let s = 0;
      for (let i = 0; i < window; i++) {
        const delta = buf[i] - buf[i + tau];
        s += delta * delta;
      }
      d[tau] = s;
    }

    // Step 3: cumulative mean normalised difference d'(tau).
    d[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      running += d[tau];
      d[tau] = running > 0 ? (d[tau] * tau) / running : 1;
    }

    // Step 4: absolute threshold — first dip under the threshold, walked to its local minimum.
    let tau = -1;
    for (let t = tauMin; t <= tauMax; t++) {
      if (d[t] < threshold) {
        while (t + 1 <= tauMax && d[t + 1] < d[t]) t++;
        tau = t;
        break;
      }
    }
    if (tau === -1) return { hz: 0, clarity: 0, rms };

    // Step 5: parabolic interpolation for sub-sample precision.
    const a = d[tau - 1];
    const b = d[tau];
    const c = d[tau + 1];
    const denom = a - 2 * b + c;
    const shift = denom !== 0 ? (a - c) / (2 * denom) : 0;
    const refined = tau + (Math.abs(shift) < 1 ? shift : 0);

    return { hz: sampleRate / refined, clarity: Math.max(0, Math.min(1, 1 - b)), rms };
  };
}
