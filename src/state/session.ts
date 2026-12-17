// Pure studio state machine reducer: idle -> countdown -> singing -> review.
import { lessons } from "../content/lessons";
import { songs } from "../content/songs";

export type SessionPhase = "idle" | "countdown" | "singing" | "review";

export interface SessionState {
  phase: SessionPhase;
  songId: string;
  lessonId: number | null;
  elapsed: number;
}

export type SessionEvent =
  | { type: "SELECT_SONG"; songId: string }
  | { type: "SELECT_LESSON"; lessonId: number; songId?: string }
  | { type: "PLAY" }
  | { type: "COUNTDOWN_DONE" }
  | { type: "TICK"; elapsed: number }
  | { type: "PAUSE" }
  | { type: "STOP" }
  | { type: "FINISH" };

export function createInitialSessionState(
  songId: string = songs[0].id,
  lessonId: number | null = null,
): SessionState {
  const validSongId = songs.some((s) => s.id === songId) ? songId : songs[0].id;
  return {
    phase: "idle",
    songId: validSongId,
    lessonId,
    elapsed: 0,
  };
}

export const initialSessionState: SessionState = createInitialSessionState();

export function sessionReducer(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case "SELECT_SONG": {
      if (!songs.some((s) => s.id === event.songId)) return state;
      return {
        phase: "idle",
        songId: event.songId,
        lessonId: null,
        elapsed: 0,
      };
    }

    case "SELECT_LESSON": {
      const lesson = lessons.find((l) => l.id === event.lessonId);
      const nextSongId = event.songId ?? lesson?.song ?? state.songId;
      return {
        phase: "idle",
        songId: songs.some((s) => s.id === nextSongId) ? nextSongId : state.songId,
        lessonId: event.lessonId,
        elapsed: 0,
      };
    }

    case "PLAY": {
      if (state.phase === "countdown" || state.phase === "singing") return state;
      return {
        ...state,
        phase: "countdown",
        elapsed: state.phase === "review" ? 0 : state.elapsed,
      };
    }

    case "COUNTDOWN_DONE": {
      if (state.phase !== "countdown") return state;
      return {
        ...state,
        phase: "singing",
      };
    }

    case "TICK": {
      if (state.phase !== "singing" && state.phase !== "idle") return state;
      return {
        ...state,
        elapsed: Math.max(0, event.elapsed),
      };
    }

    case "PAUSE": {
      if (state.phase !== "singing" && state.phase !== "countdown") return state;
      return {
        ...state,
        phase: "idle",
      };
    }

    case "STOP": {
      return {
        ...state,
        phase: "idle",
        elapsed: 0,
      };
    }

    case "FINISH": {
      return {
        ...state,
        phase: "review",
      };
    }

    default:
      return state;
  }
}
