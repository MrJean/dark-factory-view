import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { demoTickets } from "@/lib/factory/demo";
import { initialStatus, type StatusState } from "@/lib/factory/status";
import { StatusBoard } from "./StatusBoard";

const NOW = Date.parse("2026-12-22T12:00:00Z");
/** The scene's accessible name starts with "Factory scene" and then reads out the sign. */
const SCENE = /^Factory scene\b/;

function state(overrides: Partial<StatusState>): StatusState {
  return { ...initialStatus, lastUpdated: NOW, ...overrides };
}

afterEach(cleanup);

describe("StatusBoard", () => {
  it("shows the factory scene by default and switches to the list view and back", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode="busy" />);
    expect(screen.getByRole("group", { name: SCENE })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Ready (3)" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
    expect(screen.queryByRole("group", { name: SCENE })).toBeNull();
    expect(screen.getByRole("heading", { name: "Ready (3)" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Show factory scene" }));
    expect(screen.getByRole("group", { name: SCENE })).toBeTruthy();
  });

  it.each([
    ["busy", "Working on"],
    ["idle", "Idle"],
  ] as const)("%s: the scene view shows %s once, on the sign inside the scene", (mode, status) => {
    const { container } = render(
      <StatusBoard state={state({ tickets: demoTickets(mode, NOW) })} now={NOW} demoMode={mode} />,
    );
    expect(screen.queryByRole("heading", { name: status })).toBeNull();
    const matches = screen.getAllByText(status);
    expect(matches).toHaveLength(1);
    expect(matches[0].closest("[data-sign]")).not.toBeNull();
    expect(container.querySelector("svg")!.contains(matches[0])).toBe(true);
  });

  it("list view lists all 8 lanes with counts and ticket details", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode="busy" />);
    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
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

  it("list view shows Working on with the active tickets", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode="busy" />);
    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
    const section = screen.getByRole("heading", { name: "Working on" }).closest("section")!;
    expect(within(section).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getAllByText("Working on")).toHaveLength(1);
  });

  it("list view shows Idle with the number of waiting tickets", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("idle", NOW) })} now={NOW} demoMode="idle" />);
    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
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
    expect(document.querySelector('[data-lane="in-progress"]')?.getAttribute("data-count")).toBe("2");
  });

  it("shows a rate limit notice", () => {
    render(<StatusBoard state={state({ tickets: [], rateLimitedUntil: NOW + 60_000 })} now={NOW} demoMode={null} />);
    expect(screen.getByRole("alert").textContent).toMatch(/rate limit reached. Refreshing resumes at/);
  });
});
