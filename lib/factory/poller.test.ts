import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RateLimitError } from "./github";
import { createPoller, type PollResult, type Visibility } from "./poller";

function fakeVisibility() {
  let hidden = false;
  const listeners = new Set<() => void>();
  const visibility: Visibility = {
    isHidden: () => hidden,
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return {
    visibility,
    setHidden(value: boolean) {
      hidden = value;
      listeners.forEach((cb) => cb());
    },
  };
}

describe("createPoller", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-12-22T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("loads immediately and then every interval", async () => {
    const load = vi.fn(async () => "data");
    const results: PollResult<string>[] = [];
    const poller = createPoller({ load, intervalMs: 30_000, onResult: (r) => results.push(r) });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(1);
    expect(results[0]).toMatchObject({ kind: "ok", data: "data" });

    await vi.advanceTimersByTimeAsync(29_999);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(4);
    poller.stop();
  });

  it("pauses while hidden and never loads sooner than the interval when shown again", async () => {
    const load = vi.fn(async () => "data");
    const { visibility, setHidden } = fakeVisibility();
    const poller = createPoller({ load, intervalMs: 30_000, onResult: () => {}, visibility });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(1);

    setHidden(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(load).toHaveBeenCalledTimes(1);

    setHidden(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(2);

    // Quickly hiding and showing again must not cause an extra request.
    setHidden(true);
    setHidden(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(load).toHaveBeenCalledTimes(2);
    poller.stop();
  });

  it("reports the rate limit and waits until it resets", async () => {
    const resetAt = Date.now() + 90_000;
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new RateLimitError(resetAt))
      .mockResolvedValue("data");
    const results: PollResult<string>[] = [];
    const poller = createPoller({ load, intervalMs: 30_000, onResult: (r) => results.push(r) });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(results[0]).toEqual({ kind: "rate-limited", until: resetAt, at: Date.now() });

    await vi.advanceTimersByTimeAsync(89_999);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);
    expect(results[1]).toMatchObject({ kind: "ok", data: "data" });
    poller.stop();
  });

  it("reports errors and keeps polling", async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("GitHub is unreachable")).mockResolvedValue("ok");
    const results: PollResult<string>[] = [];
    const poller = createPoller({ load, intervalMs: 5_000, onResult: (r) => results.push(r) });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(results[0]).toMatchObject({ kind: "error", message: "GitHub is unreachable" });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(results[1]).toMatchObject({ kind: "ok" });
    poller.stop();
  });

  it("stops polling after stop()", async () => {
    const load = vi.fn(async () => "data");
    const poller = createPoller({ load, intervalMs: 1_000, onResult: () => {} });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    poller.stop();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
