import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { figma } from "../content/lessons";

export interface VoiceBlobProps {
  active?: boolean;
  tint?: string;
  tintRef?: { current: string };
  levelRef?: { current: { rms: number } };
  className?: string;
}

function haloGradient(color: string) {
  return `radial-gradient(circle, color-mix(in srgb, ${color} 46%, transparent), color-mix(in srgb, ${figma.blue} 22%, transparent), transparent 70%)`;
}

function dropletGradient(color: string) {
  return `radial-gradient(circle at 35% 30%, #ffffffdd, ${color} 55%, ${figma.purple})`;
}

// Siri-style liquid blob with gooey SVG filter, live RMS scaling, verdict tint, and reduced-motion support.
export function VoiceBlob({
  active = true,
  tint,
  tintRef,
  levelRef,
  className = "",
}: VoiceBlobProps) {
  const gooId = useId().replace(/:/g, "");
  const shouldReduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const dropletRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);

  const resolvedTint = tint ?? "var(--ss-coach)";

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const reachTX = useMotionValue(0);
  const reachTY = useMotionValue(0);
  const rmsTarget = useMotionValue(1);

  const spring = { stiffness: 140, damping: 15, mass: 0.6 };
  const leanX = useSpring(useTransform(px, (v) => v * 20), spring);
  const leanY = useSpring(useTransform(py, (v) => v * 20), spring);
  const reachX = useSpring(reachTX, { stiffness: 200, damping: 18 });
  const reachY = useSpring(reachTY, { stiffness: 200, damping: 18 });
  const rmsScale = useSpring(rmsTarget, { stiffness: 260, damping: 24, mass: 0.5 });

  // Pointer lean & droplet reach (disabled when prefers-reduced-motion is active)
  useEffect(() => {
    if (shouldReduceMotion) {
      px.set(0);
      py.set(0);
      reachTX.set(0);
      reachTY.set(0);
      setNear(false);
      return;
    }
    const onMove = (e: PointerEvent) => {
      const el = rootRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = (e.clientX - cx) / (r.width / 2);
      const dy = (e.clientY - cy) / (r.height / 2);
      px.set(Math.max(-1.5, Math.min(1.5, dx)));
      py.set(Math.max(-1.5, Math.min(1.5, dy)));
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      const maxR = r.width * 1.1;
      const amp = Math.max(0, 1 - dist / maxR);
      setNear(dist < r.width * 0.8);
      reachTX.set(dx * 85 * amp);
      reachTY.set(dy * 85 * amp);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [px, py, reachTX, reachTY, shouldReduceMotion]);

  // rAF loop for RMS motion-value scaling & ref-driven tint updates (zero React re-renders)
  useEffect(() => {
    if (!levelRef && !tintRef) {
      rmsTarget.set(1);
      return;
    }
    let raf = 0;
    let prevTint = tintRef?.current ?? resolvedTint;

    const tick = () => {
      if (levelRef) {
        const rms = levelRef.current?.rms ?? 0;
        const boost = shouldReduceMotion ? 0 : Math.min(0.32, rms * 2.4);
        rmsTarget.set(1 + boost);
      }
      if (tintRef && tintRef.current && tintRef.current !== prevTint) {
        prevTint = tintRef.current;
        if (haloRef.current) {
          haloRef.current.style.background = haloGradient(prevTint);
        }
        if (dropletRef.current) {
          dropletRef.current.style.background = dropletGradient(prevTint);
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [levelRef, tintRef, resolvedTint, rmsTarget, shouldReduceMotion]);

  const poke = (e: React.PointerEvent) => {
    if (shouldReduceMotion) return;
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const id = Date.now();
    setRipples((rs) => [...rs, { id, x: e.clientX - r.left, y: e.clientY - r.top }]);
    setTimeout(() => setRipples((rs) => rs.filter((p) => p.id !== id)), 700);
  };

  const energy = active ? 1 : 0.35;

  const bubbles = [
    { color: tint ?? figma.purple, posClass: "h-[130px] w-[130px] left-[85px] top-[85px]", r: 42, dur: 6, phase: 0 },
    { color: figma.blue, posClass: "h-[120px] w-[120px] left-[90px] top-[90px]", r: 50, dur: 7.5, phase: 1.1 },
    { color: figma.green, posClass: "h-[95px] w-[95px] left-[102.5px] top-[102.5px]", r: 46, dur: 8.5, phase: 2.3 },
    { color: figma.orange, posClass: "h-[85px] w-[85px] left-[107.5px] top-[107.5px]", r: 54, dur: 6.8, phase: 3.4 },
    { color: figma.red, posClass: "h-[80px] w-[80px] left-[110px] top-[110px]", r: 40, dur: 9.2, phase: 4.5 },
    { color: figma.blue, posClass: "h-[100px] w-[100px] left-[100px] top-[100px]", r: 30, dur: 7.0, phase: 5.6 },
  ];

  const initialColor = tintRef?.current || resolvedTint;

  return (
    <motion.div
      ref={rootRef}
      className={`relative h-[300px] w-[300px] select-none ${className}`.trim()}
      style={shouldReduceMotion ? undefined : { x: leanX, y: leanY, scale: rmsScale }}
      onPointerDown={poke}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
      aria-hidden="true"
    >
      <motion.div
        className="relative h-full w-full"
        animate={shouldReduceMotion ? { opacity: 1 } : { scale: near ? 1.04 : 1 }}
        transition={shouldReduceMotion ? { duration: 0.15 } : { type: "spring", stiffness: 200, damping: 18 }}
      >
      <svg width="0" height="0" className="absolute">
        <defs>
          <filter id={gooId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="14" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10"
              result="goo"
            />
            <feBlend in="SourceGraphic" in2="goo" />
          </filter>
        </defs>
      </svg>

      {/* Outer verdict-tinted halo */}
      <motion.div
        ref={haloRef}
        className="pointer-events-none absolute -inset-5 rounded-full blur-3xl transition-[background] duration-[var(--ss-dur-base)]"
        style={{ background: haloGradient(initialColor) }}
        animate={
          shouldReduceMotion
            ? { opacity: active ? 0.65 : 0.35, scale: 1 }
            : active
              ? { scale: [1, 1.12, 1], opacity: [0.5, 0.85, 0.5] }
              : { scale: 1, opacity: 0.35 }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0.2 }
            : { duration: 2.4, repeat: Infinity, ease: "easeInOut" }
        }
      />

      {/* Slow-rotating gradient ring backdrop */}
      <motion.div
        className="pointer-events-none absolute inset-6 rounded-full opacity-40 blur-md"
        style={{
          background: `conic-gradient(from 0deg, ${figma.red}, ${figma.orange}, ${figma.purple}, ${figma.blue}, ${figma.green}, ${figma.red})`,
        }}
        animate={shouldReduceMotion ? { rotate: 0 } : { rotate: 360 }}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 16, repeat: Infinity, ease: "linear" }}
      />

      {/* Liquid bubbles merged by goo filter */}
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ filter: `url(#${gooId})` }}
        animate={
          shouldReduceMotion
            ? { scale: 1 }
            : active
              ? { scale: [1, 1.04, 0.99, 1] }
              : { scale: 1 }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : { duration: 4, repeat: Infinity, ease: "easeInOut" }
        }
      >
        {bubbles.map((b, i) => {
          const staticX = Math.cos(b.phase) * b.r * 0.45;
          const staticY = Math.sin(b.phase) * b.r * 0.45;
          return (
            <motion.div
              key={i}
              className={`absolute rounded-full ${b.posClass}`}
              style={{
                background: `radial-gradient(circle at 35% 30%, #ffffffcc, ${b.color} 55%, ${b.color})`,
              }}
              animate={
                shouldReduceMotion
                  ? { x: staticX, y: staticY, scale: 1 }
                  : {
                      x: [
                        Math.cos(b.phase) * b.r * energy,
                        Math.cos(b.phase + 2) * b.r * 1.2 * energy,
                        Math.cos(b.phase + 4) * b.r * energy,
                        Math.cos(b.phase) * b.r * energy,
                      ],
                      y: [
                        Math.sin(b.phase) * b.r * energy,
                        Math.sin(b.phase + 2) * b.r * 1.2 * energy,
                        Math.sin(b.phase + 4) * b.r * energy,
                        Math.sin(b.phase) * b.r * energy,
                      ],
                      scale: active ? [1, 1.15, 0.9, 1] : [1, 1.03, 1],
                    }
              }
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: b.dur, repeat: Infinity, ease: "easeInOut" }
              }
            />
          );
        })}

        {/* Core droplet that reaches toward cursor and takes verdict tint */}
        <motion.div
          ref={dropletRef}
          className="absolute left-[107px] top-[107px] h-[86px] w-[86px] rounded-full"
          style={{
            x: shouldReduceMotion ? 0 : reachX,
            y: shouldReduceMotion ? 0 : reachY,
            background: dropletGradient(initialColor),
          }}
        />
      </motion.div>

      {/* Glassy highlight */}
      <motion.div
        className="pointer-events-none absolute left-[95px] top-[90px] h-[40px] w-[70px] rounded-full blur-xs"
        style={{
          background: "radial-gradient(ellipse at center, rgba(255,255,255,0.55), transparent 70%)",
        }}
        animate={
          shouldReduceMotion
            ? { opacity: 0.4 }
            : { opacity: active ? [0.4, 0.7, 0.4] : 0.3 }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : { duration: 2.2, repeat: Infinity, ease: "easeInOut" }
        }
      />

      {/* Pointer ripples */}
      <AnimatePresence>
        {ripples.map((rp) => (
          <motion.div
            key={rp.id}
            className="pointer-events-none absolute rounded-full border-2 border-[var(--ss-target)]"
            style={{ left: rp.x, top: rp.y }}
            initial={{ width: 0, height: 0, x: 0, y: 0, opacity: 0.8 }}
            animate={{ width: 180, height: 180, x: -90, y: -90, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
          />
        ))}
      </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
