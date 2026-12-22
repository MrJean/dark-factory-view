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

  it("busy: every room loops its own animation, with the props that go with it", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} />);
    const animations = [...document.querySelectorAll("[data-lane]")].map((r) => r.getAttribute("data-animation"));
    expect(animations).toEqual([
      "look-around",
      "queue",
      "build",
      "inspect",
      "obstacle-course",
      "board-rocket",
      "cheer",
      "wave-flag",
    ]);
    expect(new Set(animations).size).toBe(8);
    for (const lane of ["inbox", "ready", "in-progress", "in-review", "testing", "deploying", "done", "needs-human"]) {
      expect(room(lane).querySelector(".scene-anim"), lane).not.toBeNull();
    }
    expect(room("inbox").querySelector('[data-prop="hatch"]')).not.toBeNull();
    expect(room("ready").querySelector('[data-prop="gate"]')).not.toBeNull();
    expect(room("in-progress").querySelectorAll('[data-prop="hammer"]')).toHaveLength(2);
    expect(room("in-progress").querySelectorAll('[data-prop="bricks"]')).toHaveLength(2);
    expect(room("in-review").querySelector('[data-station="inspector"] [data-prop="magnifier"]')).not.toBeNull();
    expect(room("testing").querySelector('[data-prop="hurdle"]')).not.toBeNull();
    expect(room("deploying").querySelector('[data-station="rocket"]')).not.toBeNull();
    expect(within(room("done")).getByText("EXIT")).toBeTruthy();
    const flag = room("needs-human").querySelector('[data-prop="red-flag"]')!;
    expect(flag).not.toBeNull();
    // Needs human stands still: only the flag moves.
    expect(room("needs-human").querySelector("[data-body].scene-anim")).toBeNull();
  });

  it("keeps issue numbers out of the animated parts so they stay readable", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} />);
    const labels = document.querySelectorAll("[data-worker-label]");
    expect(labels).toHaveLength(demoTickets("busy", NOW).length);
    for (const label of labels) {
      expect(label.closest(".scene-anim")).toBeNull();
      expect(label.querySelector(".scene-anim")).toBeNull();
    }
  });

  it("queues Ready workers at the gate: p1, p2, p3, then oldest first", () => {
    const tickets = demoTickets("crowded", NOW);
    render(<FactoryScene tickets={tickets} />);
    const workers = [...room("ready").querySelectorAll("[data-worker]")];
    const byId = new Map(tickets.map((t) => [t.id, t]));
    const queue = workers.map((w) => byId.get(w.getAttribute("data-worker")!)!);
    expect(workers.map((w) => w.getAttribute("data-position"))).toEqual(queue.map((_, i) => String(i + 1)));
    const expected = tickets
      .filter((t) => t.lane === "ready")
      .sort((a, b) => a.priority.localeCompare(b.priority) || Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .slice(0, 12);
    expect(queue.map((t) => t.id)).toEqual(expected.map((t) => t.id));
  });

  it("busy: the sign says Working on and lists every ticket in the active rooms", () => {
    const tickets = demoTickets("busy", NOW);
    render(<FactoryScene tickets={tickets} />);
    const sign = document.querySelector("[data-sign]") as HTMLElement;
    expect(sign.getAttribute("data-status")).toBe("Working on");
    expect(screen.getAllByText("Working on")).toHaveLength(1);
    const active = tickets.filter((t) => ["in-progress", "in-review", "testing", "deploying"].includes(t.lane));
    expect(active).toHaveLength(5);
    const listed = [...sign.querySelectorAll("[data-sign-ticket]")].map((e) => e.getAttribute("data-sign-ticket"));
    expect(new Set(listed)).toEqual(new Set(active.map((t) => t.id)));
    for (const ticket of active) {
      expect(within(sign).getByText(`${ticket.project} #${ticket.number}`)).toBeTruthy();
    }
    expect(screen.getByRole("img", { name: /^Factory scene\. Working on .*dark-factory-view #7/ })).toBeTruthy();
  });

  it("idle: the sign says Idle with the number of waiting tickets", () => {
    render(<FactoryScene tickets={demoTickets("idle", NOW)} />);
    const sign = document.querySelector("[data-sign]") as HTMLElement;
    expect(sign.getAttribute("data-status")).toBe("Idle");
    expect(within(sign).getByText("Idle")).toBeTruthy();
    expect(within(sign).getByText("5 tickets waiting")).toBeTruthy();
    expect(sign.querySelectorAll("[data-sign-ticket]")).toHaveLength(0);
    expect(screen.queryByText("Working on")).toBeNull();
  });

  it("draws a walkway per floor, a door per room and one lift", () => {
    const { container } = render(<FactoryScene tickets={[]} />);
    expect(container.querySelectorAll("[data-walkway]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-lift]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-lane]")).toHaveLength(8);
    expect(screen.queryByRole("list", { name: "Helmet colours" })).toBeNull();
  });
});
