import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  Award,
  Download,
  Flame,
  Music2,
  RotateCcw,
  Share2,
} from "lucide-react";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { Logo } from "../../components/Logo";
import { SyncNotice } from "../../components/SyncNotice";
import { personas } from "../../content/personas";
import { songs } from "../../content/songs";
import { rise, stagger } from "../../design/motion";
import { useApp } from "../../state/AppProvider";
import {
  bestScore,
  currentStreak,
  lastNDays,
  type SessionRecord,
} from "../../state/history";
import type { Owner } from "../../state/localData";
import { NoteChart } from "./NoteChart";
import { ScoreRing, scoreHeadline } from "./ScoreRing";
import { shareScoreCard } from "./shareCard";
import { StreakDots } from "./StreakDots";

function formatTendency(cents: number, coverage: number): string {
  if (coverage === 0) return "Not enough singing";
  if (Math.abs(cents) <= 5) return "Right on center";
  if (cents < 0) return `Leans ${Math.abs(cents)}¢ flat`;
  return `Leans ${cents}¢ sharp`;
}

export function ResultsScreen() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { owner, media, history, allSongs } = useApp();

  const [shareStatus, setShareStatus] = useState<"idle" | "busy" | "done">("idle");
  const [shareError, setShareError] = useState<string | null>(null);

  // The browser keeps this across a change of account, so only its owner may see it.
  const pageState = location.state as {
    session?: SessionRecord;
    owner?: Owner;
    recordedUrl?: string | null;
  } | null;
  const routeState = pageState?.owner === owner ? pageState : null;

  const session =
    (id ? history.find((h) => h.id === id) : undefined) ??
    (routeState?.session && (!id || routeState.session.id === id)
      ? routeState.session
      : undefined);
  const recordedUrl =
    routeState?.recordedUrl && routeState.recordedUrl === media.recordedUrl
      ? routeState.recordedUrl
      : null;

  if (!session) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-[var(--ss-bg)] px-6 py-12 text-center text-[var(--ss-text)]">
        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--ss-border)] bg-[var(--ss-surface)] text-[var(--ss-text-muted)]">
          <Music2 className="h-6 w-6" />
        </div>
        <div className="flex flex-col gap-2 max-w-sm">
          <h1 className="ss-display text-[length:var(--ss-text-xl)] font-bold">
            Session not found
          </h1>
          <p className="text-[length:var(--ss-text-sm)] text-[var(--ss-text-muted)]">
            That take isn’t in your local history anymore, or the link is from another browser.
          </p>
        </div>
        <Link
          to="/studio"
          className="inline-flex min-h-[var(--ss-tap)] items-center gap-2 rounded-[var(--ss-radius-md)] bg-[var(--ss-coach)] px-5 py-2.5 text-[length:var(--ss-text-sm)] font-semibold text-[var(--ss-text)] hover:brightness-110 transition-[filter] duration-[var(--ss-dur-fast)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to studio
        </Link>
      </main>
    );
  }

  const song = allSongs.find((s) => s.id === session.songId) ?? songs[0];
  const coach = personas.find((p) => p.id === session.coachId) ?? personas[0];
  const streak = currentStreak(history);
  const days = lastNDays(history, 7);
  const best = bestScore(history, session.songId);
  const isPersonalBest = best !== null && session.score > 0 && session.score >= best;
  const coveragePct = Math.round(session.coverage * 100);
  const hasVideo = media.recordedMime.includes("video");

  const handleShare = async () => {
    setShareStatus("busy");
    setShareError(null);
    try {
      await shareScoreCard({
        songId: song.id,
        songTitle: song.title,
        score: session.score,
        coverage: session.coverage,
        coachName: coach.name,
        coachColor: coach.color,
        streak,
      });
      setShareStatus("done");
      setTimeout(() => setShareStatus("idle"), 2500);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setShareStatus("idle");
        return;
      }
      setShareStatus("idle");
      setShareError("Could not export score card.");
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[var(--ss-bg)] text-[var(--ss-text)]">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3">
          <Link
            to="/"
            aria-label="SoundStruck home"
            className="inline-flex min-h-[var(--ss-tap)] items-center rounded-[var(--ss-radius-sm)] px-1"
          >
            <Logo />
          </Link>

          <Link
            to="/studio"
            className="inline-flex min-h-[var(--ss-tap)] items-center gap-1.5 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-3.5 py-2 text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text-muted)] hover:bg-[var(--ss-surface-hover)] hover:text-[var(--ss-text)] transition-colors duration-[var(--ss-dur-fast)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Studio
          </Link>
        </header>

        <SyncNotice />

        <motion.main
          variants={reduceMotion ? undefined : stagger}
          initial={reduceMotion ? false : "initial"}
          animate="animate"
          className="flex flex-col gap-5"
        >
          {/* Hero Score Card */}
          <motion.section
            variants={reduceMotion ? undefined : rise}
            className="flex flex-col items-center gap-4 rounded-[var(--ss-radius-lg)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] px-6 py-8 text-center"
          >
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Chip tone="neutral">{song.title}</Chip>
              <Chip tone="coach">Coach {coach.name}</Chip>
              {isPersonalBest && (
                <Chip tone="hit">
                  <Award className="h-3.5 w-3.5" />
                  Personal best
                </Chip>
              )}
            </div>

            <ScoreRing score={session.score} />

            <h1 className="ss-display text-[length:var(--ss-text-2xl)] font-bold text-[var(--ss-text)]">
              {scoreHeadline(session.score)}
            </h1>
            {session.coverage === 0 && (
              <p className="text-[length:var(--ss-text-sm)] text-[var(--ss-text-muted)]">
                Your mic was off or too quiet — turn it on and try again.
              </p>
            )}
          </motion.section>

          {/* Two Stat Cards: Coverage & Tendency */}
          <motion.section
            variants={reduceMotion ? undefined : rise}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div className="flex flex-col gap-1 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-5">
              <span className="text-[length:var(--ss-text-xs)] font-medium uppercase tracking-wider text-[var(--ss-text-faint)]">
                Coverage
              </span>
              <span className="ss-display text-[length:var(--ss-text-xl)] font-bold text-[var(--ss-text)]">
                {coveragePct}%
              </span>
              <span className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
                of melody notes sung
              </span>
            </div>

            <div className="flex flex-col gap-1 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-5">
              <span className="text-[length:var(--ss-text-xs)] font-medium uppercase tracking-wider text-[var(--ss-text-faint)]">
                Tendency
              </span>
              <span className="ss-display text-[length:var(--ss-text-xl)] font-bold text-[var(--ss-text)]">
                {formatTendency(session.tendencyCents, session.coverage)}
              </span>
              <span className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
                average pitch center across voiced notes
              </span>
            </div>
          </motion.section>

          {/* Note-by-note chart */}
          <motion.section
            variants={reduceMotion ? undefined : rise}
            className="rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-5"
          >
            <NoteChart notes={song.melody} noteAccuracy={session.noteAccuracy} />
          </motion.section>

          {/* Streak Row */}
          <motion.section
            variants={reduceMotion ? undefined : rise}
            className="flex flex-col gap-4 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ss-hit)_16%,transparent)] text-[var(--ss-hit)]">
                <Flame className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-[length:var(--ss-text-sm)] font-semibold text-[var(--ss-text)]">
                  {streak}-day streak
                </span>
                <span className="text-[length:var(--ss-text-xs)] text-[var(--ss-text-muted)]">
                  Last 7 days
                </span>
              </div>
            </div>

            <StreakDots days={days} />
          </motion.section>

          {/* Recorded Clip Player (only for the take navigated with a live recordedUrl) */}
          {recordedUrl && (
            <motion.section
              variants={reduceMotion ? undefined : rise}
              className="flex flex-col gap-3 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg-raised)] p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[length:var(--ss-text-sm)] font-semibold text-[var(--ss-text)]">
                  Your recording
                </h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={media.downloadRecording}
                >
                  <Download className="h-4 w-4" />
                  Download {hasVideo ? "video" : "audio"}
                </Button>
              </div>

              {hasVideo ? (
                <video
                  src={recordedUrl}
                  controls
                  playsInline
                  className="max-h-72 w-full rounded-[var(--ss-radius-sm)] bg-black"
                />
              ) : (
                <audio src={recordedUrl} controls className="w-full" />
              )}
            </motion.section>
          )}

          {/* Actions */}
          <motion.section
            variants={reduceMotion ? undefined : rise}
            className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center"
          >
            <Button
              variant="primary"
              size="lg"
              className="w-full sm:w-auto sm:flex-1"
              onClick={() => navigate("/studio", { state: { songId: session.songId } })}
            >
              <RotateCcw className="h-4 w-4" />
              Sing it again
            </Button>

            <Button
              variant="secondary"
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => navigate("/studio")}
            >
              Try another song
            </Button>

            <Button
              variant="secondary"
              size="lg"
              className="w-full sm:w-auto"
              disabled={shareStatus === "busy"}
              onClick={handleShare}
            >
              <Share2 className="h-4 w-4" />
              {shareStatus === "busy"
                ? "Creating card…"
                : shareStatus === "done"
                  ? "Card ready!"
                  : "Share card"}
            </Button>
          </motion.section>

          {shareError && (
            <p role="alert" className="text-center text-[length:var(--ss-text-xs)] text-[var(--ss-miss)]">
              {shareError}
            </p>
          )}
        </motion.main>
      </div>
    </div>
  );
}
