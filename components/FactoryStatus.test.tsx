import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let demo: string | null = null;
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(demo ? { demo } : {}),
}));

import { FactoryStatus } from "./FactoryStatus";

describe("FactoryStatus", () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchSpy);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fetchSpy.mockReset();
  });

  it("?demo=moving moves a ticket every 5 seconds without calling GitHub", async () => {
    demo = "moving";
    render(<FactoryStatus />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    const counts = () =>
      [...document.querySelectorAll("[data-lane]")].map((room) => room.getAttribute("data-count")).join("|");
    const before = counts();
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(counts()).not.toBe(before);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("?demo=error keeps the tickets and shows a notice after the first load", async () => {
    demo = "error";
    render(<FactoryStatus />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.queryByRole("alert")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.getByRole("alert").textContent).toMatch(/GitHub is unreachable/);
    expect(document.querySelector('[data-lane="in-progress"]')?.getAttribute("data-count")).toBe("2");
    expect(screen.getByText(/Last updated/)).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("live mode calls the GitHub search API", async () => {
    demo = null;
    fetchSpy.mockImplementation(async () => new Response(JSON.stringify({ items: [] }), { status: 200 }));
    render(<FactoryStatus />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[0][0])).toMatch(/^https:\/\/api\.github\.com\/search\/issues\?/);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(fetchSpy).toHaveBeenCalledTimes(4);
  });
});
