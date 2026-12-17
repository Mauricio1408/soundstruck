import { LogIn, LogOut } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { useMemo } from "react";
import { Link } from "react-router";
import { Chip } from "../../components/Chip";
import { Logo } from "../../components/Logo";
import { VoiceBlob } from "../../components/VoiceBlob";
import { press, rise, stagger } from "../../design/motion";
import { useApp } from "../../state/AppProvider";
import { useAuth } from "../../state/AuthProvider";
import { currentStreak } from "../../state/history";

const MotionLink = motion.create(Link);

const reducedFade: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.16 } },
};

const reducedContainer: Variants = {
  animate: { transition: { staggerChildren: 0.02 } },
};

export function WelcomeScreen() {
  const { coachId, history } = useApp();
  const { user, signOut } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const streak = useMemo(() => currentStreak(history), [history]);
  const primaryTo = user ? (coachId ? "/studio" : "/onboarding") : "/auth";

  const containerVariants = shouldReduceMotion ? reducedContainer : stagger;
  const itemVariants = shouldReduceMotion ? reducedFade : rise;

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-[var(--ss-bg)] px-4 py-4 text-[var(--ss-text)] sm:px-6 sm:py-5">
      <header className="flex w-full items-center justify-between gap-3">
        <Logo />
        <div className="flex items-center gap-2">
          {user && streak > 0 && (
            <Chip tone="hit">
              <span aria-hidden="true">🔥</span>
              <span>{streak}-day streak</span>
            </Chip>
          )}
          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline max-w-[160px] truncate text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out"
                className="inline-flex min-h-[var(--ss-tap)] items-center gap-1.5 rounded-full border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3 py-1.5 text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="inline-flex min-h-[var(--ss-tap)] items-center gap-1.5 rounded-full border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-1.5 text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text)] hover:bg-[var(--ss-surface-hover)] transition-colors"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center py-8 text-center">
        <motion.div
          variants={containerVariants}
          initial="initial"
          animate="animate"
          className="flex w-full flex-col items-center gap-6"
        >
          <motion.div variants={itemVariants} className="flex items-center justify-center">
            <VoiceBlob active={false} />
          </motion.div>

          <motion.h1
            variants={itemVariants}
            className="ss-display text-[length:var(--ss-text-hero)] font-bold tracking-tight text-[var(--ss-text)]"
          >
            Sing. Get struck.
          </motion.h1>

          <motion.p
            variants={itemVariants}
            className="max-w-lg text-[length:var(--ss-text-md)] leading-relaxed text-[var(--ss-text-muted)] sm:text-[length:var(--ss-text-lg)]"
          >
            A vocal coach that listens in real time, right in your browser. Pitch tracking stays
            on-device; your account syncs your scores and streaks.
          </motion.p>

          <motion.div
            variants={itemVariants}
            className="mt-2 flex flex-col items-center gap-3 sm:flex-row sm:gap-4"
          >
            <MotionLink
              to={primaryTo}
              {...(shouldReduceMotion ? {} : press)}
              className="inline-flex min-h-[var(--ss-tap)] items-center justify-center rounded-[var(--ss-radius-md)] bg-[var(--ss-coach)] px-6 py-3 text-[length:var(--ss-text-md)] font-semibold text-[var(--ss-text)] transition-[filter] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] hover:brightness-110"
            >
              {user ? "Start warming up" : "Sign in to start"}
            </MotionLink>

            <Link
              to="/studio"
              className="inline-flex min-h-[var(--ss-tap)] items-center justify-center rounded-[var(--ss-radius-md)] px-4 py-2.5 text-[length:var(--ss-text-sm)] font-medium text-[var(--ss-text-muted)] transition-colors duration-[var(--ss-dur-fast)] hover:bg-[var(--ss-surface)] hover:text-[var(--ss-text)]"
            >
              Jump to studio
            </Link>
          </motion.div>
        </motion.div>
      </main>
    </div>
  );
}
