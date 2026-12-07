import { useState } from "react";
import {
  createBrowserRouter,
  Navigate,
  useLocation,
  useOutlet,
  type RouteObject,
} from "react-router";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { page } from "../design/motion";
import { AppProvider, useApp } from "../state/AppProvider";
import { WelcomeScreen } from "../features/welcome/WelcomeScreen";
import { OnboardingScreen } from "../features/onboarding/OnboardingScreen";
import { StudioScreen } from "../features/studio/StudioScreen";
import { ResultsScreen } from "../features/results/ResultsScreen";

const reducedPage: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.14 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

function FrozenOutlet() {
  const outlet = useOutlet();
  const [frozen] = useState(outlet);
  return frozen;
}

function StudioGuard() {
  const { coachId } = useApp();
  const location = useLocation();
  if (!coachId) {
    return (
      <Navigate
        to="/onboarding"
        replace
        state={{ from: `${location.pathname}${location.search}`, fromState: location.state }}
      />
    );
  }
  return <StudioScreen />;
}

function RootShell() {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  return (
    <AppProvider>
      <div className="relative h-full w-full overflow-x-hidden bg-[var(--ss-bg)] text-[var(--ss-text)]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            variants={shouldReduceMotion ? reducedPage : page}
            initial="initial"
            animate="animate"
            exit="exit"
            className="h-full w-full"
          >
            <FrozenOutlet />
          </motion.div>
        </AnimatePresence>
      </div>
    </AppProvider>
  );
}

export const routes: RouteObject[] = [
  {
    element: <RootShell />,
    children: [
      { path: "/", element: <WelcomeScreen /> },
      { path: "/onboarding", element: <OnboardingScreen /> },
      { path: "/studio", element: <StudioGuard /> },
      { path: "/results/:id", element: <ResultsScreen /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
