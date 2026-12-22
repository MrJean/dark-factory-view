import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { demoTickets } from "@/lib/factory/demo";
import { initialStatus, type StatusState } from "@/lib/factory/status";
import { StatusBoard } from "./StatusBoard";

const NOW = Date.parse("2026-12-22T12:00:00Z");

function state(overrides: Partial<StatusState>): StatusState {
  return { ...initialStatus, lastUpdated: NOW, ...overrides };
}

afterEach(cleanup);

describe("StatusBoard", () => {
  it("lists all 8 lanes with counts and ticket details", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode="busy" />);
    for (const name of ["Inbox", "Ready", "In progress", "In review", "Testing", "Deploying", "Done", "Needs human"]) {
      expect(screen.getByRole("heading", { name: new RegExp(`^${name} \\(\\d+\\)$`) })).toBeTruthy();
    }
    expect(screen.getByRole("heading", { name: "In progress (2)" })).toBeTruthy();

    const link = screen.getAllByRole("link", { name: "dark-factory-view #7" })[0];
    expect(link.getAttribute("href")).toBe("https://github.com/MrJean/dark-factory-view/issues/7");
    const item = link.closest("li")!;
    expect(within(item).getByText("Animated factory scene")).toBeTruthy();
    expect(within(item).getByText("Priority p1")).toBeTruthy();
    expect(within(item).getByText("updated 2m ago")).toBeTruthy();
  });

  it("shows Working on with the active tickets", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode="busy" />);
    const section = screen.getByRole("heading", { name: "Working on" }).closest("section")!;
    expect(within(section).getAllByRole("listitem")).toHaveLength(5);
  });

  it("shows Idle with the number of waiting tickets", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("idle", NOW) })} now={NOW} demoMode="idle" />);
    expect(screen.getByRole("heading", { name: "Idle" })).toBeTruthy();
    expect(screen.getByText("5 tickets waiting")).toBeTruthy();
  });

  it("shows how many tickets need a human", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("stuck", NOW) })} now={NOW} demoMode="stuck" />);
    expect(screen.getByText("2 tickets need you")).toBeTruthy();
  });

  it("keeps the last tickets visible with a notice when GitHub is unreachable", () => {
    render(
      <StatusBoard
        state={state({ tickets: demoTickets("busy", NOW), error: "GitHub is unreachable" })}
        now={NOW + 60_000}
        demoMode={null}
      />,
    );
    expect(screen.getByRole("alert").textContent).toMatch(/GitHub is unreachable/);
    expect(screen.getByText(/Last updated .* \(1m ago\)/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "In progress (2)" })).toBeTruthy();
  });

  it("shows a rate limit notice", () => {
    render(<StatusBoard state={state({ tickets: [], rateLimitedUntil: NOW + 60_000 })} now={NOW} demoMode={null} />);
    expect(screen.getByRole("alert").textContent).toMatch(/rate limit reached. Refreshing resumes at/);
  });
});
