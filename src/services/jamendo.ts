// Jamendo API v3 client for legally streamable Creative Commons vocal tracks.

export interface JamendoTrack {
  id: string;
  name: string;
  artist_name: string;
  duration: number;
  audio: string;
  image?: string;
  license_ccurl?: string;
}

const JAMENDO_KEY_STORAGE = "soundstruck:jamendoClientId";

export function getJamendoClientId(): string {
  const fromEnv = (import.meta.env.VITE_JAMENDO_CLIENT_ID as string | undefined)?.trim();
  if (fromEnv) return fromEnv;
  try {
    return localStorage.getItem(JAMENDO_KEY_STORAGE)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setJamendoClientId(id: string): void {
  try {
    const clean = id.trim();
    if (clean) localStorage.setItem(JAMENDO_KEY_STORAGE, clean);
    else localStorage.removeItem(JAMENDO_KEY_STORAGE);
  } catch {
    /* ignore */
  }
}

export async function searchJamendoVocalTracks(
  query: string,
  clientIdOverride?: string,
): Promise<{ tracks: JamendoTrack[]; needsClientId: boolean }> {
  const clientId = (clientIdOverride ?? getJamendoClientId()).trim();
  if (!clientId) {
    return { tracks: [], needsClientId: true };
  }
  const q = query.trim();
  const params = new URLSearchParams({
    client_id: clientId,
    format: "json",
    limit: "8",
    audioformat: "mp32",
    vocalinstrumental: "vocal",
    include: "licenses",
  });
  if (q) params.set("search", q);
  else params.set("order", "popularity_total");

  const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Jamendo search failed (${res.status}).`);
  }
  const json = (await res.json()) as { results?: JamendoTrack[] };
  return {
    tracks: Array.isArray(json.results) ? json.results.filter((t) => Boolean(t.audio)) : [],
    needsClientId: false,
  };
}
