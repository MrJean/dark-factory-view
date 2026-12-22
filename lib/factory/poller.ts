import { RateLimitError } from "./github";

export type PollResult<T> =
  | { kind: "ok"; data: T; at: number }
  | { kind: "rate-limited"; until: number; at: number }
  | { kind: "error"; message: string; at: number };

/** Lets the poller pause while the browser tab is hidden. */
export interface Visibility {
  isHidden(): boolean;
  /** Calls `onChange` when visibility changes; returns an unsubscribe function. */
  subscribe(onChange: () => void): () => void;
}

export interface PollerOptions<T> {
  load: () => Promise<T>;
  /** Minimum time between the start of two loads. */
  intervalMs: number;
  onResult: (result: PollResult<T>) => void;
  visibility?: Visibility;
  now?: () => number;
}

export interface Poller {
  start(): void;
  stop(): void;
}

export const documentVisibility: Visibility = {
  isHidden: () => typeof document !== "undefined" && document.visibilityState === "hidden",
  subscribe: (onChange) => {
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  },
};

const alwaysVisible: Visibility = { isHidden: () => false, subscribe: () => () => {} };

/**
 * Calls `load` now and then every `intervalMs`. Never starts loads closer together than
 * `intervalMs`, waits for the reset time after a rate limit, and pauses while the tab is hidden.
 */
export function createPoller<T>(options: PollerOptions<T>): Poller {
  const { load, intervalMs, onResult } = options;
  const visibility = options.visibility ?? alwaysVisible;
  const now = options.now ?? Date.now;

  let running = false;
  let inFlight = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastStart = -Infinity;
  let blockedUntil = -Infinity;
  let unsubscribe: (() => void) | undefined;

  function clear() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }

  function schedule() {
    clear();
    if (!running || inFlight || visibility.isHidden()) return;
    const nextAt = Math.max(lastStart + intervalMs, blockedUntil);
    timer = setTimeout(run, Math.max(0, nextAt - now()));
  }

  async function run() {
    timer = undefined;
    if (!running || inFlight || visibility.isHidden()) return;
    inFlight = true;
    lastStart = now();
    let result: PollResult<T>;
    try {
      result = { kind: "ok", data: await load(), at: now() };
    } catch (error) {
      if (error instanceof RateLimitError) {
        blockedUntil = error.resetAt;
        result = { kind: "rate-limited", until: error.resetAt, at: now() };
      } else {
        result = { kind: "error", message: error instanceof Error ? error.message : String(error), at: now() };
      }
    }
    inFlight = false;
    if (!running) return;
    onResult(result);
    schedule();
  }

  return {
    start() {
      if (running) return;
      running = true;
      unsubscribe = visibility.subscribe(() => (visibility.isHidden() ? clear() : schedule()));
      schedule();
    },
    stop() {
      running = false;
      clear();
      unsubscribe?.();
      unsubscribe = undefined;
    },
  };
}
