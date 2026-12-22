import type { PollResult } from "./poller";
import type { Ticket } from "./types";

/** What the page knows: the last good tickets plus any current problem. */
export interface StatusState {
  tickets: Ticket[] | null;
  lastUpdated: number | null;
  /** Set while the last load failed; the last known tickets stay. */
  error: string | null;
  /** Set while GitHub's rate limit is reached: when refreshing resumes. */
  rateLimitedUntil: number | null;
}

export const initialStatus: StatusState = {
  tickets: null,
  lastUpdated: null,
  error: null,
  rateLimitedUntil: null,
};

export function applyResult(state: StatusState, result: PollResult<Ticket[]>): StatusState {
  switch (result.kind) {
    case "ok":
      return { tickets: result.data, lastUpdated: result.at, error: null, rateLimitedUntil: null };
    case "rate-limited":
      return { ...state, error: null, rateLimitedUntil: result.until };
    case "error":
      return { ...state, error: result.message, rateLimitedUntil: null };
  }
}
