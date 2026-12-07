import { useEffect, useRef } from "react";
import { foldedCents, HIT_CENTS, MIN_CLARITY } from "../audio/scoring";
import { figma } from "../content/lessons";
import { noteToFreq, type MelodyNote } from "../content/songs";

const F_MIN = 110; // ~A2
const F_MAX = 660; // ~E5

function freqToNorm(f: number) {
  const v = (Math.log2(f) - Math.log2(F_MIN)) / (Math.log2(F_MAX) - Math.log2(F_MIN));
  return Math.max(0, Math.min(1, 1 - v));
}

function noteColor(state: "past" | "current" | "upcoming", alpha: number) {
  if (state === "current") return `rgba(26,188,254,${alpha})`;
  if (state === "past") return `rgba(245,245,247,${alpha * 0.16})`;
  return `rgba(162,89,255,${alpha})`;
}

export interface PitchWaveProps {
  playing: boolean;
  micOn: boolean;
  targetFreq: number;
  /** Read latest pitch frame from a ref without re-rendering React. */
  frameRef?: { current: { hz: number; clarity: number } };
  /** Optional getter alternative for reading pitch in Hz. */
  getPitch?: () => number;
  melody?: MelodyNote[];
  bpm?: number;
  elapsed?: number;
  /** Optional ref for 60fps elapsed time without React state ticks per frame. */
  elapsedRef?: { current: number };
  onNoteChange?: (onNote: boolean) => void;
}

export function PitchWave({
  playing,
  micOn,
  targetFreq,
  frameRef,
  getPitch,
  onNoteChange,
  melody,
  bpm = 120,
  elapsed = 0,
  elapsedRef,
}: PitchWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const histRef = useRef<number[]>([]);
  const tRef = useRef(0);
  const onNoteRef = useRef(false);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });

  const propsRef = useRef({
    playing,
    micOn,
    targetFreq,
    frameRef,
    getPitch,
    onNoteChange,
    melody,
    bpm,
    elapsed,
    elapsedRef,
  });
  propsRef.current = {
    playing,
    micOn,
    targetFreq,
    frameRef,
    getPitch,
    onNoteChange,
    melody,
    bpm,
    elapsed,
    elapsedRef,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const applySize = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      sizeRef.current = { width, height };
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    applySize(canvas.clientWidth, canvas.clientHeight);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      applySize(entry.contentRect.width, entry.contentRect.height);
    });
    ro.observe(canvas);

    const MAX = 160;

    const readHz = (): number => {
      const { frameRef: fRef, getPitch: getter } = propsRef.current;
      if (fRef) {
        const frame = fRef.current;
        return frame.clarity >= MIN_CLARITY && frame.hz > 0 ? frame.hz : 0;
      }
      return getter ? getter() : 0;
    };

    const render = () => {
      const {
        playing: isPlaying,
        micOn: isMicOn,
        targetFreq: tFreq,
        onNoteChange: handleNote,
        melody: notes,
        bpm: songBpm,
        elapsed: propElapsed,
        elapsedRef: eRef,
      } = propsRef.current;

      const { width: w, height: h } = sizeRef.current;
      if (w <= 0 || h <= 0) {
        rafRef.current = requestAnimationFrame(render);
        return;
      }

      const nowElapsed = eRef ? eRef.current : propElapsed;

      ctx.clearRect(0, 0, w, h);
      tRef.current += 0.05;

      const secPerBeat = 60 / songBpm;
      const WINDOW = 6;
      const PAD_TOP = 8;
      const PAD_BOT = 8;
      const drawH = Math.max(1, h - PAD_TOP - PAD_BOT);

      // --- Scrolling piano-roll melody blocks ---
      if (notes && notes.length > 0) {
        let noteStart = 0;
        const viewStart = nowElapsed - 1;
        const viewEnd = nowElapsed + WINDOW;

        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          const dur = n.beats * secPerBeat;
          const noteEnd = noteStart + dur;

          if (noteEnd > viewStart && noteStart < viewEnd) {
            const freq = noteToFreq(n.note);
            const normY = freqToNorm(freq);
            const y = PAD_TOP + normY * drawH;

            const x1 = ((noteStart - viewStart) / (viewEnd - viewStart)) * w;
            const x2 = ((noteEnd - viewStart) / (viewEnd - viewStart)) * w;
            const blockW = Math.max(3, x2 - x1 - 2);

            let state: "past" | "current" | "upcoming" = "upcoming";
            if (noteEnd <= nowElapsed) state = "past";
            else if (noteStart <= nowElapsed && noteEnd > nowElapsed) state = "current";

            const blockH = 14;
            const radius = Math.min(4, blockW / 2);
            ctx.fillStyle = noteColor(state, state === "current" ? 0.52 : 0.32);
            ctx.beginPath();
            ctx.roundRect(x1 + 1, y - blockH / 2, blockW, blockH, radius);
            ctx.fill();

            if (state === "current") {
              ctx.strokeStyle = figma.blue;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.roundRect(x1 + 1, y - blockH / 2, blockW, blockH, radius);
              ctx.stroke();
            }

            if (blockW > 28) {
              ctx.fillStyle = state === "current" ? "#f5f5f7" : "rgba(245,245,247,0.45)";
              ctx.font = "500 10px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "middle";
              const label = n.lyric?.trim() || n.note;
              ctx.fillText(label, x1 + 6, y + 0.5);
            }
          }
          noteStart = noteEnd;
        }

        // Playhead line (1s from left edge)
        const playheadX = (1 / (WINDOW + 1)) * w;
        ctx.strokeStyle = isPlaying ? "rgba(245,245,247,0.28)" : "rgba(245,245,247,0.12)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(playheadX, 0);
        ctx.lineTo(playheadX, h);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // --- Target note band ---
      const targetNorm = tFreq > 0 ? freqToNorm(tFreq) : 0.5;
      const targetY = PAD_TOP + targetNorm * drawH;

      ctx.fillStyle = "rgba(255,255,255,0.035)";
      ctx.fillRect(0, targetY - 11, w, 22);
      ctx.strokeStyle = "rgba(26,188,254,0.32)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, targetY);
      ctx.lineTo(w, targetY);
      ctx.stroke();
      ctx.setLineDash([]);

      // --- Sample live pitch ---
      let sample = -1;
      let rawHz = 0;
      if (isMicOn) {
        rawHz = readHz();
        if (rawHz > 0) {
          const displayHz =
            isPlaying && tFreq > 0
              ? tFreq * Math.pow(2, foldedCents(rawHz, tFreq) / 1200)
              : rawHz;
          sample = freqToNorm(displayHz);
        }
      } else if (isPlaying) {
        sample = targetNorm + Math.sin(tRef.current * 3) * 0.035;
      }

      histRef.current.push(sample);
      if (histRef.current.length > MAX) histRef.current.shift();

      let onNote = false;
      if (isMicOn && isPlaying && rawHz > 0 && tFreq > 0) {
        onNote = Math.abs(foldedCents(rawHz, tFreq)) <= HIT_CENTS;
      }
      if (onNote !== onNoteRef.current) {
        onNoteRef.current = onNote;
        handleNote?.(onNote);
      }

      // --- Scrolling pitch trace ---
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, `${figma.blue}44`);
      grad.addColorStop(0.6, figma.purple);
      grad.addColorStop(1, onNote ? figma.green : figma.blue);
      ctx.lineWidth = 2.75;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = grad;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < histRef.current.length; i++) {
        const s = histRef.current[i];
        const x = (i / (MAX - 1)) * w;
        if (s < 0) {
          started = false;
          continue;
        }
        const y = PAD_TOP + s * drawH;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.shadowColor = onNote ? figma.green : figma.purple;
      ctx.shadowBlur = onNote ? 12 : 6;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // --- Current pitch dot & nudge cue ---
      if (sample >= 0) {
        const y = PAD_TOP + sample * drawH;
        if (onNote) {
          ctx.beginPath();
          ctx.arc(w - 10, y, 11, 0, Math.PI * 2);
          ctx.fillStyle = `${figma.green}33`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(w - 10, y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = onNote ? figma.green : "#f5f5f7";
        ctx.fill();

        if (!onNote && tFreq > 0 && isPlaying && isMicOn) {
          const tooHigh = sample < targetNorm;
          ctx.fillStyle = tooHigh ? figma.orange : figma.blue;
          ctx.font = "600 14px Inter, system-ui, sans-serif";
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(tooHigh ? "↓" : "↑", w - 22, y);
        }
      }

      // --- Subtle note scale labels on left edge when idle ---
      if (!isPlaying && !isMicOn) {
        const refNotes = ["C5", "G4", "E4", "C4", "A3"];
        ctx.fillStyle = "rgba(245,245,247,0.22)";
        ctx.font = "500 9px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        for (const n of refNotes) {
          const freq = noteToFreq(n);
          if (freq > 0) {
            const y = PAD_TOP + freqToNorm(freq) * drawH;
            ctx.fillText(n, 6, y);
          }
        }
      }

      rafRef.current = requestAnimationFrame(render);
    };

    rafRef.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="block h-full w-full" aria-label="Live pitch piano roll" />;
}
