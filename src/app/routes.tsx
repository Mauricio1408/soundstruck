import { lazy, Suspense, useState, type ReactNode } from "react";
import {
  createBrowserRouter,
  Navigate,
  useLocation,
  useOutlet,
  type RouteObject,
} from "react-router";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { Loader2 } from "lucide-react";
import { page } from "../design/motion";
import { AuthProvider, useAuth } from "../state/AuthProvider";
import { AppProvider, useApp } from "../state/AppProvider";
import { WelcomeScreen } from "../features/welcome/WelcomeScreen";

const AuthScreen = lazy(() =>
  import("../features/auth/AuthScreen").then((m) => ({ default: m.AuthScreen })),
);
const OnboardingScreen = lazy(() =>
  import("../features/onboarding/OnboardingScreen").then((m) => ({ default: m.OnboardingScreen })),
);
const StudioScreen = lazy(() =>
  import("../features/studio/StudioScreen").then((m) => ({ default: m.StudioScreen })),
);
const ResultsScreen = lazy(() =>
  import("../features/results/ResultsScreen").then((m) => ({ default: m.ResultsScreen })),
);

const reducedPage: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.14 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

function PageFallback() {
  return (
    <div className="flex h-dvh w-full items-center justify-center bg-[var(--ss-bg)] text-[var(--ss-text-muted)]">
      <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading" />
    </div>
  );
}

function FrozenOutlet() {
  const outlet = useOutlet();
  const [frozen] = useState(outlet);
  return frozen;
}

/** Leaves once. The old page stays on screen while it fades out, and must not redirect again. */
function Redirect({ to }: { to: string }) {
  const location = useLocation();
  const [state] = useState({
    from: `${location.pathname}${location.search}`,
    fromState: location.state,
  });
  return <Navigate to={to} replace state={state} />;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, configured } = useAuth();
  if (loading) return <PageFallback />;
  if (configured && !user) {
    return <Redirect to="/auth" />;
  }
  return <>{children}</>;
}

function StudioGuard() {
  const { coachId } = useApp();
  if (!coachId) {
    return <Redirect to="/onboarding" />;
  }
  return <StudioScreen />;
}

function RootShell() {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  return (
    <AuthProvider>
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
              <Suspense fallback={<PageFallback />}>
                <FrozenOutlet />
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </div>
      </AppProvider>
    </AuthProvider>
  );
}

export const routes: RouteObject[] = [
  {
    element: <RootShell />,
    children: [
      { path: "/", element: <WelcomeScreen /> },
      { path: "/auth", element: <AuthScreen /> },
      {
        path: "/onboarding",
        element: (
          <RequireAuth>
            <OnboardingScreen />
          </RequireAuth>
        ),
      },
      {
        path: "/studio",
        element: (
          <RequireAuth>
            <StudioGuard />
          </RequireAuth>
        ),
      },
      {
        path: "/results/:id",
        element: (
          <RequireAuth>
            <ResultsScreen />
          </RequireAuth>
        ),
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
