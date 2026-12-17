import { ArrowLeft, Loader2, Lock, Mail, User as UserIcon } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "../../components/Button";
import { Logo } from "../../components/Logo";
import { useAuth } from "../../state/AuthProvider";

type Mode = "signin" | "signup" | "reset";

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.29 6.62l4 3.09c.94-2.84 3.59-4.95 6.71-4.95z"
      />
    </svg>
  );
}

export function AuthScreen() {
  const { user, loading, error, signInWithEmail, signUpWithEmail, signInWithGoogle, resetPassword, clearError } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as { from?: string; fromState?: unknown } | null) ?? null;
  const target = state?.from || "/studio";

  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      navigate(target, { replace: true, state: state?.fromState });
    }
  }, [loading, user, navigate, target, state?.fromState]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setNotice(null);
    clearError();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email, password);
      } else if (mode === "signup") {
        await signUpWithEmail(email, password, name);
      } else {
        const ok = await resetPassword(email);
        if (ok) {
          setNotice("Password reset email sent. Check your inbox.");
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setNotice(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } finally {
      setBusy(false);
    }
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
        <Link
          to="/"
          className="inline-flex min-h-[var(--ss-tap)] items-center gap-1.5 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center py-8">
        <div className="flex w-full flex-col gap-5 rounded-[var(--ss-radius-lg)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-6 sm:p-7">
          <div className="flex flex-col gap-1.5 text-center">
            <h1 className="ss-display text-[length:var(--ss-text-xl)] font-bold text-[var(--ss-text)]">
              {mode === "signin"
                ? "Sign in to SoundStruck"
                : mode === "signup"
                  ? "Create your account"
                  : "Reset password"}
            </h1>
            <p className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
              {mode === "signin"
                ? "Save your streaks, pitch scores, and vocal coach across devices."
                : mode === "signup"
                  ? "Start tracking your pitch accuracy and daily singing streak."
                  : "We'll email you a link to pick a new password."}
            </p>
          </div>

          {mode !== "reset" && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="inline-flex min-h-[var(--ss-tap)] w-full items-center justify-center gap-2.5 rounded-[var(--ss-radius-md)] border border-[var(--ss-border-strong)] bg-[var(--ss-surface)] px-4 py-2.5 text-[length:var(--ss-text-sm)] font-medium text-[var(--ss-text)] hover:bg-[var(--ss-surface-hover)] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <GoogleGlyph />
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[var(--ss-text-faint)]">
                <span className="h-px flex-1 bg-[var(--ss-border)]" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-[var(--ss-border)]" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {mode === "signup" && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)]">
                  Display name
                </span>
                <div className="relative flex items-center">
                  <UserIcon className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ss-text-faint)]" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    maxLength={80}
                    className="min-h-[var(--ss-tap)] w-full rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg)] pl-9 pr-3 text-[length:var(--ss-text-sm)] text-[var(--ss-text)] placeholder:text-[var(--ss-text-faint)] focus:border-[var(--ss-target)] focus:outline-none"
                  />
                </div>
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)]">
                Email
              </span>
              <div className="relative flex items-center">
                <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ss-text-faint)]" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="min-h-[var(--ss-tap)] w-full rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg)] pl-9 pr-3 text-[length:var(--ss-text-sm)] text-[var(--ss-text)] placeholder:text-[var(--ss-text-faint)] focus:border-[var(--ss-target)] focus:outline-none"
                />
              </div>
            </label>

            {mode !== "reset" && (
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)]">
                    Password
                  </span>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => switchMode("reset")}
                      className="text-[11px] text-[var(--ss-target)] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ss-text-faint)]" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="min-h-[var(--ss-tap)] w-full rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg)] pl-9 pr-3 text-[length:var(--ss-text-sm)] text-[var(--ss-text)] placeholder:text-[var(--ss-text-faint)] focus:border-[var(--ss-target)] focus:outline-none"
                  />
                </div>
              </label>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-[var(--ss-radius-sm)] border border-[color-mix(in_srgb,var(--ss-miss)_36%,transparent)] bg-[color-mix(in_srgb,var(--ss-miss)_12%,transparent)] px-3 py-2 text-[length:var(--ss-text-xs)] text-[var(--ss-miss)]"
              >
                {error}
              </p>
            )}

            {notice && (
              <p
                role="status"
                className="rounded-[var(--ss-radius-sm)] border border-[color-mix(in_srgb,var(--ss-hit)_36%,transparent)] bg-[color-mix(in_srgb,var(--ss-hit)_12%,transparent)] px-3 py-2 text-[length:var(--ss-text-xs)] text-[var(--ss-hit)]"
              >
                {notice}
              </p>
            )}

            <Button type="submit" variant="primary" size="lg" disabled={busy} className="mt-1 w-full">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
            </Button>
          </form>

          <div className="text-center text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
            {mode === "signin" ? (
              <>
                New here?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="font-semibold text-[var(--ss-target)] hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="font-semibold text-[var(--ss-target)] hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
