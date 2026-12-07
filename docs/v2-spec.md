# SoundStruck v2 build spec

Source of truth for the v2 makeover. Brand stays a **Figma homage**: the five Figma accents and the Figma-pun lesson names stay, but every accent now has one role (see `src/design/tokens.css`).

## Already written (do not rewrite; import and use)
- `src/design/tokens.css`: CSS variables `--ss-*` (colors by role, type scale, radii, motion). Fonts: Bricolage Grotesque (display, class `ss-display`), Inter (UI), JetBrains Mono (numbers, class `ss-mono`).
- `src/design/motion.ts`: `springSnappy`, `springSoft`, `easeOut`, `page`, `stagger`, `rise`, `press` presets for `motion/react`.
- `src/audio/usePitch.ts`: mic + AudioWorklet YIN pitch. `{ status, errorMessage, frameRef, start({echoCancellation}), stop, subscribe(fn), stream }`. `frameRef.current = { hz, clarity, rms }`.
- `src/audio/scoring.ts`: `createScorer(song)` → `push(t, hz, clarity)` returns `{ index, verdict: "hit"|"close"|"miss"|"silent", cents }`; `result()` → `SessionScore { score 0..100, notes[], coverage, tendencyCents }`. Also `noteStarts`, `foldedCents`, `HIT_CENTS`.
- `src/state/history.ts`: `saveSession`, `getSession(id)`, `loadHistory`, `currentStreak`, `lastNDays`, `bestScore`.

## Routes (react-router 7, `createBrowserRouter`, data-free)
| Path | Screen |
|---|---|
| `/` | Welcome |
| `/onboarding` | Coach picker → mic check (2 steps, one URL, step in state) |
| `/studio` | Studio (redirects to `/onboarding` if no coach chosen yet) |
| `/results/:id` | Results for a saved session (not found → friendly empty state with "Back to studio") |

Wrap routes in `AnimatePresence mode="wait"` keyed by pathname, using the `page` variants. Add `vercel.json` with an SPA rewrite to `/index.html`.

## App-level state (`src/state/`)
- `AppProvider` (context) holds: `coachId` (persisted to localStorage `soundstruck:coach`), `micMode: "headphones" | "speakers"` (persisted), the single `usePitch()` instance (so the mic stays alive from mic check into the studio), and the camera/recording parts of the old `useAudioEngine` (move them into `src/audio/useMedia.ts`; drop its `detectPitch`, `pitchRef`, `startMic`, `stopMic`).
- `src/state/session.ts`: a `useReducer` studio machine. States: `idle → countdown → singing → review`. Events: `SELECT_SONG`, `SELECT_LESSON`, `PLAY`, `COUNTDOWN_DONE`, `TICK(elapsed)`, `PAUSE`, `STOP`, `FINISH`. Pure reducer, exported for tests.

## Screens
### Welcome `/`
Full-bleed dark stage. Centered `VoiceBlob` (idle breathing), the hero line in `ss-display` at `--ss-text-hero`: "Sing. Get struck." Subline: "A vocal coach that listens in real time, right in your browser. Nothing leaves your device." Primary CTA "Start warming up" (`--ss-coach` fill) → `/onboarding`, or `/studio` if a coach is already saved. Secondary text link "Jump to studio". If history exists, show a small streak chip (`--ss-hit`) top-right: "🔥 3-day streak".

### Onboarding `/onboarding`
Step indicator (2 dots). **Step 1, pick your coach:** 3 large cards (Nova, Ember, Fern from `personas.tsx`) in a row (stacked on mobile), each with its doodle, name, a one-line vibe and a "Hear me" button that calls `speakAs(persona, "Hi! I'm Nova. Let's find your voice.")`. Selected card: 2px ring in the persona color plus a spring scale of 1.02. "Continue" is disabled until one is picked.
**Step 2, mic check:** "Hum any note." Live level meter (a bar from `frameRef.rms`, rAF-driven, no React state per frame) and a live note readout (`ss-mono`, e.g. "A3 · +12¢") once clarity ≥ 0.8. A segmented control: "Headphones" / "Speakers"; Speakers calls `start({echoCancellation:true})`, with the helper text "Speakers mode stops the guide melody from being scored as your voice." Permission states from `status`: requesting (spinner), denied/unavailable/error (inline card with `errorMessage` and "Try again"), and "on" with a green check after 1s of voiced input. "Enter studio" → `/studio`. "Skip for now" is also allowed.

### Studio `/studio`
**Desktop (≥1024px):** a 2-zone layout, not 3 equal columns. The stage takes the remaining width; a 320px collapsible right rail has tabs **Songs · Lessons · Coach** (Coach = voice changer + camera toggle + wake word). Top bar: logo lockup left; streak chip and a mic status pill right. **Tablet/mobile (<1024px):** stage full width; the rail becomes a bottom sheet (drag handle, snap points at 18% and 70%, `springSoft`). Touch targets ≥ 44px.
**Stage, top to bottom:** song title (`ss-display`, `--ss-text-xl`) + progress scrubber with `ss-mono` timestamps; the blob (or camera feed as the background when stage-camera is on); the lyrics track (current word big, next 3 dimmed, words colored by verdict once sung); the `PitchWave` piano roll (**pass `melody`, `bpm`, `elapsed`**, which v1 forgot); transport (prev, play/pause 64px, next, record).
**Live feedback:** each pitch frame goes through `scorer.push(elapsed, hz, clarity)`. The verdict drives the blob tint (hit → `--ss-hit` glow, close → `--ss-close`, miss → `--ss-miss`, silent → `--ss-coach`) and a cents needle beside the piano roll ("♭ flat / ♯ sharp"). The coach bubble speaks at most once every 4s (throttled), with short lines like "Up a touch", "Locked in!", "Breathe, then hit the high note".
**Count-in:** 3-2-1 numbers in `ss-display` at hero size with `--ss-live`, each scaling 1.4→1 with opacity, plus an optional metronome click.
**Finish:** on song end, run `scorer.result()`, `saveSession(...)`, confetti if score ≥ 80, then `navigate('/results/' + id)`.
**Header "Live" badge:** shows only while singing or recording (v1 always showed it).
**Recording:** the record button turns `--ss-live` with a pulsing dot and an `ss-mono` timer; when stopped, the clip appears on the results screen.

### Results `/results/:id`
Brilliant/Babbel style. Score count-up 0→N (`ss-display` hero, 900ms ease-out) inside a ring that fills in the verdict color. Headline by band: ≥85 "Struck gold.", 60–84 "Getting warmer.", <60 "Every pro started here." Two stat cards: **Coverage** (% of notes sung) and **Tendency** ("Leans 18¢ flat" / "Right on center"). **Note-by-note chart:** hand-rolled SVG bars, one per melody note, height = accuracy, colored by band, lyric under each bar, hover/focus shows the note name and cents. **Streak row:** 7 dots from `lastNDays`, today ringed. Personal best badge if this is a new `bestScore`. Actions: "Sing it again" (primary) → `/studio` with the same song, "Try another song", "Share card" (keep the v1 canvas score-card generator but restyle it to the tokens; Web Share API, falling back to download).

## Component rules
- Tailwind classes + CSS variables. **No inline `style={{}}`** except dynamic values (colors from data, transforms).
- Every icon-only button has an `aria-label`. No clickable `div`s. Lists of choices are radio groups (`role="radiogroup"` or real inputs).
- Keyboard: Space = play/pause (not when focus is in an input), R = record, Esc = stop, ←/→ = previous/next song. Show a "?" shortcut sheet.
- `useReducedMotion()` from motion: when true, swap springs for opacity-only fades and stop the blob's idle wobble.
- Per-frame visuals (meter, piano roll, needle, blob tint) are driven by refs/rAF or motion values, never `setState` at frame rate.
- Remove dead code: `figma-theme.ts` `voiceProfiles`/`songChoices` (keep `figma` + `lessons`, moved to `src/content/`), and `src/app/components/ui/*` files nobody imports.

## File layout
```
src/app/App.tsx            router provider only
src/app/routes.tsx
src/content/               songs.ts, lessons.ts, personas.tsx (moved)
src/features/welcome/      WelcomeScreen.tsx
src/features/onboarding/   OnboardingScreen.tsx, CoachPicker.tsx, MicCheck.tsx, LevelMeter.tsx
src/features/studio/       StudioScreen.tsx, Stage.tsx, LyricsTrack.tsx, Transport.tsx, StudioRail.tsx, BottomSheet.tsx, CentsNeedle.tsx, CountIn.tsx, ShortcutsSheet.tsx, useStudioSession.ts
src/features/results/      ResultsScreen.tsx, ScoreRing.tsx, NoteChart.tsx, StreakDots.tsx, shareCard.ts
src/components/            VoiceBlob.tsx, PitchWave.tsx, Logo.tsx, Button.tsx, Chip.tsx (shared)
```
