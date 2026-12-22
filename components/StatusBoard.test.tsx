import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DEMO_MODES, demoTickets } from "@/lib/factory/demo";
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
    // The priority badge shows "p1" and reads "Priority p1" to screen readers.
    expect(item.querySelector("[data-priority]")?.textContent).toBe("Priority p1");
    expect(within(item).getByText("updated 2m ago")).toBeTruthy();
  });

  it("busy: every list row shows its project colour, matching the scene legend", () => {
    const tickets = demoTickets("busy", NOW);
    render(<StatusBoard state={state({ tickets })} now={NOW} demoMode="busy" />);
    const legend = new Map(
      [...document.querySelectorAll("[data-legend] [data-project]")].map((e) => [
        e.getAttribute("data-project"),
        (e.querySelector("[data-swatch]") as HTMLElement).style.backgroundColor,
      ]),
    );
    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
    const rows = document.querySelectorAll("[data-list-view] [data-ticket]");
    expect(rows).toHaveLength(tickets.length);
    for (const row of rows) {
      const ticket = tickets.find((t) => t.id === row.getAttribute("data-ticket"))!;
      const swatch = row.querySelector("[data-swatch]") as HTMLElement;
      expect(swatch.style.backgroundColor).not.toBe("");
      expect(swatch.style.backgroundColor).toBe(legend.get(ticket.project));
      expect(row.querySelector("[data-priority]")?.textContent).toBe(`Priority ${ticket.priority}`);
      expect(row.textContent).toMatch(/updated (just now|\d+[mhd] ago)/);
    }
  });

  it("puts the title, last update time and view button together in one header", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode="busy" />);
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("heading", { level: 1, name: "Dark factory status" })).toBeTruthy();
    expect(within(header).getByText(/^Last updated /)).toBeTruthy();
    expect(within(header).getByRole("button", { name: "Show list view" })).toBeTruthy();
  });

  it("gives the view button visible hover and keyboard focus styles", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode="busy" />);
    const button = screen.getByRole("button", { name: "Show list view" });
    expect(button.className).toMatch(/\bhover:bg-accent\b/);
    expect(button.className).toMatch(/\bfocus-visible:outline-2\b/);
    expect(button.className).toMatch(/\bfocus-visible:outline-focus\b/);
  });

  it("stuck: Needs human is red in the list view, and empty lanes are subdued", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("stuck", NOW) })} now={NOW} demoMode="stuck" />);
    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
    const needsHuman = document.querySelector('[data-list-view] [data-lane="needs-human"]') as HTMLElement;
    expect(needsHuman.getAttribute("data-alarm")).toBe("true");
    expect(needsHuman.className).toMatch(/\bborder-alarm\b/);
    for (const lane of document.querySelectorAll("[data-list-view] [data-lane]")) {
      const empty = lane.getAttribute("data-count") === "0";
      expect(lane.getAttribute("data-empty"), lane.getAttribute("data-lane")!).toBe(empty ? "true" : null);
      if (empty) expect(lane.className).toMatch(/\bborder-dashed\b/);
    }
  });

  it("an empty Needs human lane is subdued, not red", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("idle", NOW) })} now={NOW} demoMode="idle" />);
    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
    const needsHuman = document.querySelector('[data-list-view] [data-lane="needs-human"]') as HTMLElement;
    expect(needsHuman.getAttribute("data-count")).toBe("0");
    expect(needsHuman.getAttribute("data-alarm")).toBeNull();
    expect(needsHuman.getAttribute("data-empty")).toBe("true");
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

  it.each(DEMO_MODES.map((mode) => [mode.id, mode.name] as const))(
    "%s: both views show the demo notice with a Back to live link",
    (mode, name) => {
      render(<StatusBoard state={state({ tickets: demoTickets(mode, NOW) })} now={NOW} demoMode={mode} />);
      for (const viewButton of ["Show list view", "Show factory scene"]) {
        const notice = document.querySelector("[data-demo-notice]") as HTMLElement;
        expect(notice.textContent).toContain(`Demo: ${name}. This is sample data.`);
        expect(within(notice).getByRole("link", { name: "Back to live" }).getAttribute("href")).toBe("/");
        fireEvent.click(screen.getByRole("button", { name: viewButton }));
      }
    },
  );

  it("the live page shows no demo notice", () => {
    render(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode={null} />);
    expect(document.querySelector("[data-demo-notice]")).toBeNull();
    expect(screen.queryByText(/This is sample data/)).toBeNull();
  });

  it("has the Demo states button next to the view button in both views, also while loading", () => {
    const { rerender } = render(<StatusBoard state={state({ tickets: null })} now={NOW} demoMode={null} />);
    expect(within(screen.getByRole("banner")).getByRole("button", { name: "Demo states" })).toBeTruthy();
    rerender(<StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode={null} />);
    for (const viewButton of ["Show list view", "Show factory scene"]) {
      const header = screen.getByRole("banner");
      expect(within(header).getByRole("button", { name: "Demo states" })).toBeTruthy();
      fireEvent.click(within(header).getByRole("button", { name: viewButton }));
    }
  });

  it("choosing a demo mode keeps the current view and closes the panel", () => {
    window.history.replaceState(null, "", "/");
    const { rerender } = render(
      <StatusBoard state={state({ tickets: demoTickets("busy", NOW) })} now={NOW} demoMode={null} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show list view" }));
    fireEvent.click(screen.getByRole("button", { name: "Demo states" }));
    fireEvent.click(screen.getByRole("link", { name: /^Stuck/ }));
    expect(window.location.search).toBe("?demo=stuck");
    expect(screen.queryByRole("navigation", { name: "Demo states" })).toBeNull();

    // The page re-renders with the new mode (loading, then its tickets) and stays in the list view.
    rerender(<StatusBoard state={state({ tickets: null })} now={NOW} demoMode="stuck" />);
    rerender(<StatusBoard state={state({ tickets: demoTickets("stuck", NOW) })} now={NOW} demoMode="stuck" />);
    expect(document.querySelector("[data-list-view]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Show factory scene" })).toBeTruthy();
    expect(document.querySelector("[data-demo-notice]")?.textContent).toContain("Demo: Stuck.");
  });

  it("shows a rate limit notice", () => {
    render(<StatusBoard state={state({ tickets: [], rateLimitedUntil: NOW + 60_000 })} now={NOW} demoMode={null} />);
    expect(screen.getByRole("alert").textContent).toMatch(/rate limit reached. Refreshing resumes at/);
  });
});
