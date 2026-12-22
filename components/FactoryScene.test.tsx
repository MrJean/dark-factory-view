import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { demoTickets } from "@/lib/factory/demo";
import { FactoryScene } from "./FactoryScene";

const NOW = Date.parse("2026-12-22T12:00:00Z");

afterEach(cleanup);

function room(lane: string): HTMLElement {
  return document.querySelector(`[data-lane="${lane}"]`) as HTMLElement;
}

describe("FactoryScene", () => {
  it("draws 8 rooms, each with its name and ticket count", () => {
    const tickets = demoTickets("busy", NOW);
    render(<FactoryScene tickets={tickets} />);
    const expected: Array<[string, string, number]> = [
      ["inbox", "Inbox", 2],
      ["ready", "Ready", 3],
      ["in-progress", "In progress", 2],
      ["in-review", "In review", 1],
      ["testing", "Testing", 1],
      ["deploying", "Deploying", 1],
      ["done", "Done", 2],
      ["needs-human", "Needs human", 1],
    ];
    expect(document.querySelectorAll("[data-lane]")).toHaveLength(8);
    for (const [lane, title, count] of expected) {
      expect(within(room(lane)).getByText(title)).toBeTruthy();
      expect(room(lane).querySelector("[data-room-count]")?.textContent).toBe(String(count));
    }
  });

  it("busy: one worker per ticket in its lane's room, labelled with its issue number", () => {
    const tickets = demoTickets("busy", NOW);
    render(<FactoryScene tickets={tickets} />);
    expect(document.querySelectorAll("[data-worker]")).toHaveLength(tickets.length);
    for (const ticket of tickets) {
      const worker = room(ticket.lane).querySelector(`[data-worker="${ticket.id}"]`) as HTMLElement;
      expect(worker).toBeTruthy();
      expect(within(worker).getByText(`#${ticket.number}`)).toBeTruthy();
    }
    expect(document.querySelector("[data-overflow]")).toBeNull();
  });

  it("crowded: Ready shows 12 workers and +3, with a count of 15", () => {
    render(<FactoryScene tickets={demoTickets("crowded", NOW)} />);
    const ready = room("ready");
    expect(ready.querySelectorAll("[data-worker]")).toHaveLength(12);
    expect(within(ready).getByText("+3")).toBeTruthy();
    expect(ready.querySelector("[data-room-count]")?.textContent).toBe("15");
  });

  it("gives each project a different helmet colour, matching the legend", () => {
    const tickets = demoTickets("busy", NOW);
    render(<FactoryScene tickets={tickets} />);
    const legend = screen.getByRole("list", { name: "Helmet colours" });
    const entries = within(legend).getAllByRole("listitem");
    const projects = [...new Set(tickets.map((t) => t.project))].sort();
    expect(entries.map((entry) => entry.textContent)).toEqual(projects);

    const legendColours = new Map(entries.map((e) => [e.getAttribute("data-project"), e.getAttribute("data-helmet")]));
    expect(new Set(legendColours.values()).size).toBe(projects.length);
    for (const worker of document.querySelectorAll("[data-worker]")) {
      expect(worker.getAttribute("data-helmet")).toBe(legendColours.get(worker.getAttribute("data-project")));
    }
  });

  it("draws each legend swatch with its own size, border and helmet colour, without utility CSS", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} />);
    const entries = within(screen.getByRole("list", { name: "Helmet colours" })).getAllByRole("listitem");
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      const swatch = entry.querySelector<HTMLElement>("[data-swatch]");
      expect(swatch).not.toBeNull();
      const style = swatch!.style;
      expect(style.display).toBe("inline-block");
      expect(style.width).toBe("16px");
      expect(style.height).toBe("16px");
      expect(style.border).toContain("2px solid");
      const expected = document.createElement("span");
      expected.style.backgroundColor = entry.getAttribute("data-helmet")!;
      expect(style.backgroundColor).not.toBe("");
      expect(style.backgroundColor).toBe(expected.style.backgroundColor);
    }
  });

  it("starts the lift cable below the LIFT label", () => {
    const { container } = render(<FactoryScene tickets={[]} />);
    const lift = container.querySelector("[data-lift]")!;
    const label = within(lift as HTMLElement).getByText("LIFT");
    const cable = lift.querySelector("[data-lift-cable]")!;
    expect(Number(cable.getAttribute("y"))).toBeGreaterThan(Number(label.getAttribute("y")));
  });

  it("draws a walkway per floor, a door per room and one lift", () => {
    const { container } = render(<FactoryScene tickets={[]} />);
    expect(container.querySelectorAll("[data-walkway]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-lift]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-lane]")).toHaveLength(8);
    expect(screen.queryByRole("list", { name: "Helmet colours" })).toBeNull();
  });
});
