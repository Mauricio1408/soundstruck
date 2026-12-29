import { Globe, Loader2, Search, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { extractMelodyFromAudio } from "../../audio/melodyExtractor";
import type { Song } from "../../content/songs";
import {
  getJamendoClientId,
  searchJamendoVocalTracks,
  setJamendoClientId,
  type JamendoTrack,
} from "../../services/jamendo";
import { fetchSyncedLyrics } from "../../services/lrclib";
import { useStudioSession } from "./useStudioSession";

function guessMetaFromFilename(filename: string): { title: string; artist: string } {
  const clean = filename.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();
  const parts = clean.split(" - ");
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  }
  return { title: clean || "Uploaded track", artist: "" };
}

export function SongImportPanel() {
  const { importAndSelectSong } = useStudioSession();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<"upload" | "internet">("upload");
  const [statusText, setStatusText] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Upload metadata overrides
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadArtist, setUploadArtist] = useState("");

  // Jamendo search state
  const [query, setQuery] = useState("");
  const [clientIdInput, setClientIdInput] = useState(() => getJamendoClientId());
  const [needsClientId, setNeedsClientId] = useState(() => !getJamendoClientId());
  const [results, setResults] = useState<JamendoTrack[]>([]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const guessed = guessMetaFromFilename(file.name);
    const title = uploadTitle.trim() || guessed.title;
    const artist = uploadArtist.trim() || guessed.artist;

    setBusy(true);
    setError(null);
    setProgress(5);
    setStatusText("Analyzing vocal melody in browser…");

    try {
      const arrayBuffer = await file.arrayBuffer();
      const [{ timedNotes, durationSec }, lyrics] = await Promise.all([
        extractMelodyFromAudio(arrayBuffer, (pct) => setProgress(pct)),
        fetchSyncedLyrics(title, artist).catch(() => null),
      ]);

      const objectUrl = URL.createObjectURL(file);
      const song: Song = {
        id: `local-${Date.now()}`,
        title,
        artist: artist || undefined,
        bpm: 110,
        durationSec,
        source: "local",
        audioUrl: objectUrl,
        melody: [],
        timedNotes,
        lyrics: lyrics ?? undefined,
      };
      importAndSelectSong(song);
      setStatusText(
        `Loaded ${timedNotes.length} notes${lyrics ? ` & ${lyrics.length} synced lyric lines` : " (no LRCLIB lyrics found)"}.`,
      );
      setUploadTitle("");
      setUploadArtist("");
    } catch (err) {
      setError((err as Error)?.message || "Could not analyze audio file. Try a standard MP3 or WAV.");
    } finally {
      setBusy(false);
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    setStatusText("Searching Creative Commons vocal tracks…");
    try {
      if (clientIdInput.trim()) {
        setJamendoClientId(clientIdInput.trim());
      }
      const res = await searchJamendoVocalTracks(query, clientIdInput);
      setNeedsClientId(res.needsClientId);
      setResults(res.tracks);
      setStatusText(
        res.needsClientId
          ? null
          : res.tracks.length > 0
            ? `Found ${res.tracks.length} vocal tracks.`
            : "No vocal tracks matched that search.",
      );
    } catch (err) {
      setError((err as Error)?.message || "Search failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLoadJamendo = async (track: JamendoTrack) => {
    setBusy(true);
    setError(null);
    setProgress(10);
    setStatusText(`Loading "${track.name}" + syncing lyrics & melody…`);
    try {
      const [lyrics, extracted] = await Promise.all([
        fetchSyncedLyrics(track.name, track.artist_name, track.duration).catch(() => null),
        (async () => {
          try {
            const resp = await fetch(track.audio);
            if (!resp.ok) return null;
            const buf = await resp.arrayBuffer();
            return await extractMelodyFromAudio(buf, (pct) => setProgress(pct));
          } catch {
            return null;
          }
        })(),
      ]);

      const song: Song = {
        id: `jamendo-${track.id}`,
        title: track.name,
        artist: track.artist_name,
        bpm: 110,
        durationSec: extracted?.durationSec || track.duration,
        source: "jamendo",
        audioUrl: track.audio,
        attribution: `CC via Jamendo · ${track.artist_name}${track.license_ccurl ? ` (${track.license_ccurl})` : ""}`,
        melody: [],
        timedNotes: extracted?.timedNotes ?? [],
        lyrics: lyrics ?? undefined,
      };
      importAndSelectSong(song);
      setStatusText(
        `Loaded "${track.name}" (${song.timedNotes?.length ?? 0} notes${lyrics ? `, ${lyrics.length} lyric lines` : ""}).`,
      );
    } catch (err) {
      setError((err as Error)?.message || "Could not load track.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 flex flex-col gap-2.5 rounded-[var(--ss-radius-md)] border border-[var(--ss-border)] bg-[var(--ss-bg)]/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ss-text-faint)]">
          Add Songs
        </span>
        <div className="inline-flex rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`inline-flex min-h-[var(--ss-tap)] items-center gap-1 whitespace-nowrap rounded px-2 py-1 cursor-pointer ${
              mode === "upload"
                ? "bg-[var(--ss-surface-active)] text-[var(--ss-text)]"
                : "text-[var(--ss-text-muted)]"
            }`}
          >
            <Upload className="h-3 w-3" />
            MP3/WAV
          </button>
          <button
            type="button"
            onClick={() => setMode("internet")}
            className={`inline-flex min-h-[var(--ss-tap)] items-center gap-1 whitespace-nowrap rounded px-2 py-1 cursor-pointer ${
              mode === "internet"
                ? "bg-[var(--ss-surface-active)] text-[var(--ss-text)]"
                : "text-[var(--ss-text-muted)]"
            }`}
          >
            <Globe className="h-3 w-3" />
            Internet CC
          </button>
        </div>
      </div>

      {mode === "upload" ? (
        <div className="flex flex-col gap-2">
          <p className="text-[11px] text-[var(--ss-text-muted)]">
            Drop an MP3/WAV to extract melody notes in-browser (Basic Pitch) and auto-sync lyrics via LRCLIB.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="Title (optional)"
              aria-label="Song title for lyric lookup"
              className="min-h-[var(--ss-tap)] min-w-0 rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 py-1.5 text-[11px] text-[var(--ss-text)] placeholder:text-[var(--ss-text-faint)]"
            />
            <input
              type="text"
              value={uploadArtist}
              onChange={(e) => setUploadArtist(e.target.value)}
              placeholder="Artist (optional)"
              aria-label="Artist name for lyric lookup"
              className="min-h-[var(--ss-tap)] min-w-0 rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 py-1.5 text-[11px] text-[var(--ss-text)] placeholder:text-[var(--ss-text-faint)]"
            />
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[var(--ss-tap)] w-full items-center justify-center gap-2 rounded-[var(--ss-radius-sm)] border border-dashed border-[var(--ss-border-strong)] bg-[var(--ss-surface)] px-3 py-2 text-[length:var(--ss-text-xs)] font-medium text-[var(--ss-text)] hover:bg-[var(--ss-surface-hover)] disabled:opacity-50 cursor-pointer"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>{busy ? `Analyzing… ${progress}%` : "Choose MP3 / WAV file"}</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleSearch} className="flex flex-col gap-2">
          {needsClientId && (
            <div className="flex flex-col gap-1">
              <p className="text-[11px] text-[var(--ss-text-muted)]">
                Enter your free Jamendo Client ID (from{" "}
                <a
                  href="https://developer.jamendo.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--ss-target)] underline"
                >
                  developer.jamendo.com
                </a>
                ) to stream Creative Commons vocal tracks.
              </p>
              <input
                type="text"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
                placeholder="Jamendo Client ID"
                aria-label="Jamendo Client ID"
                className="min-h-[var(--ss-tap)] min-w-0 rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 py-1.5 text-[11px] text-[var(--ss-text)] placeholder:text-[var(--ss-text-faint)]"
              />
            </div>
          )}

          <div className="flex gap-1.5">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vocal tracks (pop, acoustic…)"
              aria-label="Search Jamendo vocal tracks"
              className="min-h-[var(--ss-tap)] min-w-0 flex-1 rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 py-1.5 text-[11px] text-[var(--ss-text)] placeholder:text-[var(--ss-text-faint)]"
            />
            <button
              type="submit"
              disabled={busy}
              aria-label="Search tracks"
              className="inline-flex min-h-[var(--ss-tap)] min-w-[var(--ss-tap)] items-center justify-center rounded-[var(--ss-radius-sm)] bg-[var(--ss-coach)] px-2.5 text-[var(--ss-text)] hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            </button>
          </div>

          {results.length > 0 && (
            <div className="flex max-h-40 flex-col gap-1 overflow-y-auto pr-0.5">
              {results.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLoadJamendo(t)}
                  className="flex min-h-[var(--ss-tap)] shrink-0 items-center justify-between gap-2 rounded-[var(--ss-radius-sm)] border border-[var(--ss-border)] bg-[var(--ss-surface)] px-2.5 py-1.5 text-left hover:bg-[var(--ss-surface-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-[var(--ss-text)]">
                      {t.name}
                    </div>
                    <div className="truncate text-[10px] text-[var(--ss-text-faint)]">
                      {t.artist_name}
                    </div>
                  </div>
                  <span className="ss-mono shrink-0 text-[10px] text-[var(--ss-target)]">Load</span>
                </button>
              ))}
            </div>
          )}
        </form>
      )}

      {statusText && !error && (
        <p className="text-[11px] text-[var(--ss-text-muted)]">{statusText}</p>
      )}
      {error && (
        <p role="alert" className="text-[11px] text-[var(--ss-miss)]">
          {error}
        </p>
      )}
    </div>
  );
}
