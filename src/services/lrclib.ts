// LRCLIB synced lyrics client + standard & Enhanced LRC parser.
import type { LyricLine, LyricWord } from "../content/songs";

export interface LrclibResult {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

const LINE_TS_RE = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const WORD_TS_RE = /<(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g;

function toSeconds(minStr: string, secStr: string, fracStr?: string): number {
  const m = parseInt(minStr, 10);
  const s = parseInt(secStr, 10);
  if (!fracStr) return m * 60 + s;
  const frac = fracStr.length === 1 ? parseInt(fracStr, 10) / 10 : fracStr.length === 2 ? parseInt(fracStr, 10) / 100 : parseInt(fracStr, 10) / 1000;
  return m * 60 + s + frac;
}

/** Parses standard `[mm:ss.xx] line` and Enhanced LRC `<mm:ss.xx> word` timestamps into sorted LyricLine[]. */
export function parseLrc(lrc: string, songDurationSec?: number): LyricLine[] {
  const rawEntries: { startSec: number; text: string; words?: LyricWord[] }[] = [];

  for (const rawLine of lrc.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(LINE_TS_RE)];
    if (matches.length === 0) continue;
    const remainder = rawLine.replace(LINE_TS_RE, "").trim();
    if (!remainder) continue;

    // Check for Enhanced LRC inline word timestamps
    const wordMatches = [...remainder.matchAll(WORD_TS_RE)];
    let words: LyricWord[] | undefined;
    let cleanText = remainder;

    if (wordMatches.length > 0) {
      words = wordMatches
        .map((wm) => ({
          startSec: toSeconds(wm[1], wm[2], wm[3]),
          endSec: 0,
          text: wm[4].trim(),
        }))
        .filter((w) => w.text.length > 0);
      cleanText = words.map((w) => w.text).join(" ");
    }

    for (const m of matches) {
      rawEntries.push({
        startSec: toSeconds(m[1], m[2], m[3]),
        text: cleanText,
        words: words ? words.map((w) => ({ ...w })) : undefined,
      });
    }
  }

  rawEntries.sort((a, b) => a.startSec - b.startSec);

  return rawEntries.map((entry, idx) => {
    const nextStart = rawEntries[idx + 1]?.startSec;
    const endSec =
      nextStart !== undefined
        ? Math.max(entry.startSec + 0.4, nextStart)
        : songDurationSec && songDurationSec > entry.startSec
          ? songDurationSec
          : entry.startSec + 4;

    if (entry.words && entry.words.length > 0) {
      for (let i = 0; i < entry.words.length; i++) {
        entry.words[i].endSec =
          i + 1 < entry.words.length
            ? Math.max(entry.words[i].startSec + 0.1, entry.words[i + 1].startSec)
            : endSec;
      }
    }

    return {
      startSec: entry.startSec,
      endSec,
      text: entry.text,
      words: entry.words,
    };
  });
}

export async function searchLrclib(query: string): Promise<LrclibResult[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    headers: {
      "Lrclib-Client": "SoundStruck v2 (https://soundstruck.web.app)",
    },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return [];
  return data.filter((r): r is LrclibResult => Boolean(r && typeof r.trackName === "string"));
}

export async function fetchSyncedLyrics(
  trackName: string,
  artistName?: string,
  durationSec?: number,
): Promise<LyricLine[] | null> {
  const q = [trackName, artistName].filter(Boolean).join(" ").trim();
  if (!q) return null;
  const results = await searchLrclib(q);
  const withSync = results.filter((r) => Boolean(r.syncedLyrics));
  if (withSync.length === 0) return null;

  // Prefer closest duration match if provided
  const best =
    durationSec && durationSec > 0
      ? withSync.reduce((a, b) =>
          Math.abs((a.duration || 0) - durationSec) <= Math.abs((b.duration || 0) - durationSec) ? a : b,
        )
      : withSync[0];

  const parsed = parseLrc(best.syncedLyrics!, durationSec || best.duration);
  return parsed.length > 0 ? parsed : null;
}
