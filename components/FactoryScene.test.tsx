import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTickets, moveOneTicket } from "@/lib/factory/demo";
import type { Ticket } from "@/lib/factory/types";
import { MAX_WALK_MS } from "@/lib/factory/walk";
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
    expect(screen.getByRole("group", { name: /^Factory scene\. Working on .*dark-factory-view #7/ })).toBeTruthy();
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

function withLane(tickets: readonly Ticket[], id: string, lane: Ticket["lane"]): Ticket[] {
  return tickets.map((t) => (t.id === id ? { ...t, lane } : t));
}

function makeTicket(number: number, lane: Ticket["lane"]): Ticket {
  return {
    id: `p#${number}`,
    project: "p",
    number,
    title: `Ticket ${number}`,
    url: `https://example.com/${number}`,
    lane,
    priority: "p2",
    state: "open",
    createdAt: new Date(NOW - number * 1000).toISOString(),
    updatedAt: new Date(NOW).toISOString(),
  };
}

describe("FactoryScene: workers walking between rooms", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function moved(): { before: Ticket[]; after: Ticket[]; id: string } {
    const before = demoTickets("moving", NOW);
    const after = moveOneTicket(before, 0, NOW);
    const id = after.find((t, i) => t.lane !== before[i].lane)!.id;
    return { before, after, id };
  }

  function walker(id: string): Element | null {
    return document.querySelector(`[data-walker="${id}"]`);
  }

  function inRoom(lane: string, id: string): Element | null {
    return room(lane).querySelector(`[data-worker="${id}"]`);
  }

  function count(lane: string): string | null | undefined {
    return room(lane).querySelector("[data-room-count]")?.textContent;
  }

  function advance(ms: number) {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  }

  it("on first load every worker is directly in its room, with nobody walking", () => {
    render(<FactoryScene tickets={demoTickets("moving", NOW)} />);
    expect(document.querySelectorAll("[data-walker]")).toHaveLength(0);
    expect(room("inbox").querySelectorAll("[data-worker]")).toHaveLength(1);
  });

  it("walks a moved worker to its new room, with room counts already correct, then starts the room's animation", () => {
    const { before, after, id } = moved();
    const { rerender } = render(<FactoryScene tickets={before} />);
    rerender(<FactoryScene tickets={after} />);

    // On its way: not drawn in either room yet, but the counts follow the data.
    expect(walker(id)).not.toBeNull();
    expect(walker(id)!.getAttribute("data-walk-to")).toBe("ready");
    expect(inRoom("inbox", id)).toBeNull();
    expect(inRoom("ready", id)).toBeNull();
    expect(count("inbox")).toBe("0");
    expect(count("ready")).toBe("2");
    expect(walker(id)!.querySelector(".anim-walk")).not.toBeNull();

    advance(1000);
    expect(walker(id)).not.toBeNull();
    expect(count("ready")).toBe("2");

    advance(MAX_WALK_MS);
    expect(walker(id)).toBeNull();
    expect(inRoom("ready", id)).not.toBeNull();
    expect(inRoom("ready", id)!.querySelector(".anim-queue")).not.toBeNull();
  });

  it("uses the doors, walkways and lift when the new room is on the other floor, arriving within 4 seconds", () => {
    const before = demoTickets("moving", NOW);
    const id = before.find((t) => t.lane === "in-review")!.id;
    const { rerender } = render(<FactoryScene tickets={before} />);
    rerender(<FactoryScene tickets={withLane(before, id, "testing")} />);
    const places: string[] = [];
    for (let t = 0; t < MAX_WALK_MS; t += 20) {
      advance(20);
      const place = walker(id)?.getAttribute("data-place");
      if (place && places[places.length - 1] !== place) places.push(place);
    }
    expect(places).toEqual(["room", "door", "walkway", "lift", "walkway", "door", "room"]);
    expect(walker(id)).toBeNull();
    expect(inRoom("testing", id)).not.toBeNull();
  });

  it("drops a new Inbox ticket through the hatch, shows other new tickets directly, and fades out removed ones", () => {
    const { rerender } = render(<FactoryScene tickets={[makeTicket(1, "done")]} />);
    rerender(<FactoryScene tickets={[makeTicket(2, "inbox"), makeTicket(3, "testing")]} />);
    expect(walker("p#2")).not.toBeNull();
    expect(walker("p#3")).toBeNull();
    expect(inRoom("testing", "p#3")).not.toBeNull();
    expect(document.querySelector('[data-leaving="p#1"]')?.classList.contains("scene-fade")).toBe(true);
    expect(count("done")).toBe("0");

    advance(1000);
    expect(walker("p#2")).toBeNull();
    expect(inRoom("inbox", "p#2")).not.toBeNull();
    expect(document.querySelector('[data-leaving="p#1"]')).toBeNull();
  });

  it("after the tab was hidden, workers appear directly in their current rooms", () => {
    const { before, after, id } = moved();
    const { rerender } = render(<FactoryScene tickets={before} />);
    rerender(<FactoryScene tickets={after} />);
    expect(walker(id)).not.toBeNull();

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(walker(id)).toBeNull();
    expect(inRoom("ready", id)).not.toBeNull();

    // The first data after coming back is shown without walking too.
    rerender(<FactoryScene tickets={moveOneTicket(after, 1, NOW)} />);
    expect(document.querySelectorAll("[data-walker]")).toHaveLength(0);
  });
});

describe("FactoryScene: worker details", () => {
  function worker(id: string): HTMLElement {
    return document.querySelector(`[data-worker="${id}"]`) as HTMLElement;
  }

  function panel(): HTMLElement | null {
    return screen.queryByRole("dialog");
  }

  it("clicking a worker shows its project, title, priority, lane, time since last update and GitHub link", () => {
    const tickets = demoTickets("busy", NOW);
    const ticket = tickets.find((t) => t.id === "dark-factory-docs#2")!;
    render(<FactoryScene tickets={tickets} now={NOW} />);
    expect(panel()).toBeNull();

    fireEvent.click(worker(ticket.id));
    const dialog = panel()!;
    expect(dialog).not.toBeNull();
    expect(within(dialog).getByRole("heading", { name: "Getting started guide" })).toBeTruthy();
    expect(dialog.querySelector('[data-field="project"]')?.textContent).toBe("dark-factory-docs #2");
    expect(dialog.querySelector('[data-field="priority"]')?.textContent).toBe("p2");
    expect(dialog.querySelector('[data-field="lane"]')?.textContent).toBe("In review");
    expect(dialog.querySelector('[data-field="updated"]')?.textContent).toBe("11m ago");
    const link = within(dialog).getByRole("link", { name: "Open on GitHub" });
    expect(link.getAttribute("href")).toBe(ticket.url);
    expect(link.getAttribute("href")).toMatch(/^https:\/\/github\.com\/[^/]+\/dark-factory-docs\/issues\/2$/);
    expect(worker(ticket.id).getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(dialog);
  });

  it("every worker is a button reachable with Tab; Enter opens the panel and Escape closes it", () => {
    const tickets = demoTickets("busy", NOW);
    render(<FactoryScene tickets={tickets} now={NOW} />);
    const workers = [...document.querySelectorAll("[data-worker]")];
    expect(workers).toHaveLength(tickets.length);
    for (const w of workers) {
      expect(w.getAttribute("role")).toBe("button");
      expect(w.getAttribute("tabindex")).toBe("0");
      expect(w.getAttribute("aria-label")).toMatch(/Show details$/);
    }

    const target = worker("dark-factory-view#7");
    target.focus();
    fireEvent.keyDown(target, { key: "Enter" });
    expect(panel()?.getAttribute("data-worker-panel")).toBe("dark-factory-view#7");

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(target);
  });

  it("the close button closes the panel", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} now={NOW} />);
    fireEvent.click(worker("dark-factory-playground#16"));
    fireEvent.click(screen.getByRole("button", { name: "Close ticket details" }));
    expect(panel()).toBeNull();
  });
});

describe("FactoryScene: moods", () => {
  it("idle: the lights are dimmed, the machines sleep and there is no warning light", () => {
    render(<FactoryScene tickets={demoTickets("idle", NOW)} now={NOW} />);
    expect(document.querySelector("[data-scene]")?.getAttribute("data-idle")).toBe("true");
    expect(document.querySelector('[data-lights="dim"]')).not.toBeNull();
    expect(room("in-review").querySelector('[data-station="inspector"]')?.getAttribute("data-asleep")).toBe("true");
    expect(room("in-review").querySelector('[data-prop="magnifier"].scene-anim')).toBeNull();
    expect(room("deploying").querySelector('[data-station="rocket"]')?.getAttribute("data-asleep")).toBe("true");
    expect(room("deploying").querySelector('[data-prop="flame"]')).toBeNull();
    expect(document.querySelector("[data-warning-light]")).toBeNull();
  });

  it("idle: the artwork is dimmed, but room names, counts and issue numbers are not", () => {
    render(<FactoryScene tickets={demoTickets("idle", NOW)} now={NOW} />);
    const filterId = document.querySelector("svg filter")?.getAttribute("id");
    expect(filterId).toBeTruthy();
    const dimmed = document.querySelectorAll(`[data-art][filter="url(#${filterId})"]`);
    expect(dimmed.length).toBeGreaterThan(0);
    expect(document.querySelectorAll("[data-art]:not([filter])")).toHaveLength(0);
    // Every room's walls and every worker's sprite are dimmed.
    for (const r of document.querySelectorAll("[data-lane]")) {
      expect(r.querySelector(":scope > [data-art][filter]"), r.getAttribute("data-lane")!).not.toBeNull();
    }
    for (const w of document.querySelectorAll("[data-worker]")) {
      expect(w.querySelector("[data-body]")?.closest("[filter]")).not.toBeNull();
    }
    // No text in the scene is inside a dimmed group, except the decorative "z Z".
    const texts = [...document.querySelectorAll("svg text")].filter((t) => !t.closest("[data-snore]"));
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) {
      expect(text.closest("[filter]"), text.textContent!).toBeNull();
    }
    expect(within(room("done")).getByText("EXIT").closest("[filter]")).toBeNull();
    expect(screen.getByText("LIFT").closest("[filter]")).toBeNull();
  });

  it("stuck: the Needs human room turns red", () => {
    render(<FactoryScene tickets={demoTickets("stuck", NOW)} now={NOW} />);
    expect(room("needs-human").getAttribute("data-alarm")).toBe("true");
    expect(room("needs-human").querySelector("[data-room-header]")?.getAttribute("class")).toMatch(/\bfill-alarm\b/);
    expect(room("ready").getAttribute("data-alarm")).toBeNull();
  });

  it("busy: not dimmed, machines awake, and the warning light is on for its needs-human ticket", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} now={NOW} />);
    expect(document.querySelector("[data-scene]")?.getAttribute("data-idle")).toBe("false");
    expect(document.querySelector('[data-lights="dim"]')).toBeNull();
    expect(document.querySelectorAll("[data-art][filter]")).toHaveLength(0);
    expect(room("deploying").querySelector('[data-prop="flame"]')).not.toBeNull();
    expect(document.querySelector('[data-warning-light="on"]')).not.toBeNull();
    expect(screen.getByRole("group", { name: /Warning light on: 1 ticket needs a human/ })).toBeTruthy();
  });

  it("stuck: the warning light is on", () => {
    render(<FactoryScene tickets={demoTickets("stuck", NOW)} now={NOW} />);
    expect(document.querySelector('[data-warning-light="on"]')).not.toBeNull();
  });

  it("stale: exactly one worker looks asleep, with shut eyes and nothing moving", () => {
    const tickets = demoTickets("stale", NOW);
    render(<FactoryScene tickets={tickets} now={NOW} />);
    const asleep = document.querySelectorAll('[data-worker][data-asleep="true"]');
    expect(asleep).toHaveLength(1);
    const sleeper = asleep[0] as HTMLElement;
    expect(sleeper.getAttribute("data-worker")).toBe(tickets.find((t) => t.lane === "in-progress")!.id);
    expect(sleeper.querySelector('[data-eyes="closed"]')).not.toBeNull();
    expect(sleeper.querySelector("[data-snore]")).not.toBeNull();
    expect(sleeper.querySelector('[data-prop="hammer"].scene-anim')).toBeNull();

    fireEvent.click(sleeper);
    expect(screen.getByRole("dialog").querySelector('[data-field="updated"]')?.textContent).toBe("2h ago (asleep)");
  });

  it("busy: no worker looks asleep", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} now={NOW} />);
    expect(document.querySelectorAll('[data-asleep="true"]')).toHaveLength(0);
  });

  it("a working worker falls asleep once its ticket has had no update for 60 minutes", () => {
    const tickets = [makeTicket(1, "testing")];
    const { rerender } = render(<FactoryScene tickets={tickets} now={NOW + 59 * 60_000} />);
    expect(document.querySelector('[data-worker="p#1"]')?.getAttribute("data-asleep")).toBeNull();
    rerender(<FactoryScene tickets={tickets} now={NOW + 60 * 60_000} />);
    expect(document.querySelector('[data-worker="p#1"]')?.getAttribute("data-asleep")).toBe("true");
  });
});

describe("FactoryScene: phones and reduced motion", () => {
  const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("scrolls the scene inside its own box so the page does not scroll sideways", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} now={NOW} />);
    const scroll = document.querySelector("[data-scene-scroll]") as HTMLElement;
    expect(scroll.querySelector("svg")).not.toBeNull();
    expect(scroll.className).toMatch(/\boverflow-x-auto\b/);
    expect(scroll.className).toMatch(/\bmax-w-full\b/);
    expect(document.querySelector("[data-scene]")?.className).toMatch(/\bmin-w-0\b/);
    expect(document.querySelector("[data-scene-frame]")?.className).toMatch(/\bmin-w-0\b/);
  });

  it("puts the legend and hint in one row above the scene, and hides the count summary visually", () => {
    render(<FactoryScene tickets={demoTickets("busy", NOW)} now={NOW} />);
    const toolbar = document.querySelector("[data-scene-toolbar]") as HTMLElement;
    expect(toolbar.className).toMatch(/\bflex\b/);
    expect(toolbar.querySelector("[data-legend]")).not.toBeNull();
    expect(toolbar.querySelector("[data-scene-hint]")).not.toBeNull();
    expect(toolbar.nextElementSibling?.querySelector("svg")).not.toBeNull();
    const summary = document.querySelector("figcaption") as HTMLElement;
    expect(summary.classList.contains("sr-only")).toBe(true);
    expect(summary.textContent).toMatch(/^Inbox: 2 tickets, Ready: 3 tickets/);
  });

  it("uses one dark theme from Tailwind, whatever the device colour scheme", () => {
    expect(css).toMatch(/@import "tailwindcss"/);
    expect(css).toMatch(/@theme\s*\{[^}]*--color-accent:\s*#f2c230/);
    expect(css).toMatch(/color-scheme:\s*dark/);
    expect(css).not.toMatch(/prefers-color-scheme/);
  });

  it("with reduced motion, turns off every animation and transition in the scene", () => {
    const block = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toMatch(/\[data-scene\] \*/);
    expect(block).toMatch(/animation:\s*none !important/);
    expect(block).toMatch(/transition:\s*none !important/);
  });

  it("with reduced motion, a moved worker appears straight in its new room without walking", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const before = demoTickets("moving", NOW);
    const after = moveOneTicket(before, 0, NOW);
    const id = after.find((t, i) => t.lane !== before[i].lane)!.id;
    const { rerender } = render(<FactoryScene tickets={before} now={NOW} />);
    rerender(<FactoryScene tickets={after} now={NOW} />);
    expect(document.querySelectorAll("[data-walker]")).toHaveLength(0);
    expect(room("ready").querySelector(`[data-worker="${id}"]`)).not.toBeNull();
  });
});
