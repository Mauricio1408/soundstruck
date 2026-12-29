import { ArrowLeft } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "../../components/Button";
import { Logo } from "../../components/Logo";
import { easeOut, press } from "../../design/motion";
import { useApp } from "../../state/AppProvider";
import { CoachPicker } from "./CoachPicker";
import { MicCheck } from "./MicCheck";

const stepVariants: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: easeOut },
  exit: { opacity: 0, y: -8, transition: { duration: 0.16, ease: [0.65, 0, 0.35, 1] } },
};

const reducedStepVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.14 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

export function OnboardingScreen() {
  const { coachId, setCoachId } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const routeState =
    (location.state as { from?: string; fromState?: unknown } | null) ?? null;

  const [selectedCoachId, setSelectedCoachId] = useState<string | null>(coachId);
  const [step, setStep] = useState<1 | 2>(1);

  const handleSelectCoach = (id: string) => {
    setSelectedCoachId(id);
    setCoachId(id);
  };

  const handleContinue = () => {
    if (!selectedCoachId) return;
    setCoachId(selectedCoachId);
    setStep(2);
  };

  const handleEnterStudio = () => {
    const dest = routeState?.from?.startsWith("/studio") ? routeState.from : "/studio";
    navigate(dest, { state: routeState?.fromState });
  };

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[var(--ss-bg)] px-4 py-4 text-[var(--ss-text)] sm:px-6 sm:py-5">
      <header className="flex w-full items-center justify-between gap-3">
        <Link
          to="/"
          aria-label="SoundStruck home"
          className="inline-flex min-h-[var(--ss-tap)] items-center rounded-[var(--ss-radius-sm)] px-1"
        >
          <Logo />
        </Link>

        {/* 2-dot step indicator */}
        <div className="flex items-center gap-2" aria-label={`Step ${step} of 2`}>
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full transition-colors duration-[var(--ss-dur-fast)] ${
              step === 1 ? "bg-[var(--ss-coach)]" : "bg-[var(--ss-hit)]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full transition-colors duration-[var(--ss-dur-fast)] ${
              step === 2 ? "bg-[var(--ss-coach)]" : "bg-[var(--ss-border-strong)]"
            }`}
          />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center py-8">
        <AnimatePresence mode="wait" initial={false}>
          {step === 1 ? (
            <motion.section
              key="step-coach"
              variants={shouldReduceMotion ? reducedStepVariants : stepVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex w-full flex-col items-center gap-8"
            >
              <div className="flex flex-col items-center gap-2 text-center">
                <h1 className="ss-display text-[length:var(--ss-text-2xl)] font-bold text-[var(--ss-text)]">
                  Pick your coach.
                </h1>
                <p className="text-[length:var(--ss-text-sm)] text-[var(--ss-text-muted)]">
                  Choose who guides your warm-ups and gives live feedback.
                </p>
              </div>

              <CoachPicker selectedId={selectedCoachId} onSelect={handleSelectCoach} />

              <motion.button
                type="button"
                disabled={!selectedCoachId}
                onClick={handleContinue}
                {...(shouldReduceMotion ? {} : press)}
                className="inline-flex min-h-[var(--ss-tap)] cursor-pointer items-center justify-center rounded-[var(--ss-radius-md)] bg-[var(--ss-coach)] px-8 py-3 text-[length:var(--ss-text-md)] font-semibold text-[var(--ss-text)] transition-[filter,opacity] duration-[var(--ss-dur-fast)] ease-[var(--ss-ease-out)] hover:brightness-110 disabled:pointer-events-none disabled:opacity-45"
              >
                Continue
              </motion.button>
            </motion.section>
          ) : (
            <motion.section
              key="step-mic"
              variants={shouldReduceMotion ? reducedStepVariants : stepVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex w-full flex-col items-center gap-6"
            >
              <div className="w-full max-w-lg">
                <Button variant="ghost" size="sm" aria-label="Back to coach picker" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Back</span>
                </Button>
              </div>

              <MicCheck onComplete={handleEnterStudio} onSkip={handleEnterStudio} />
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
