import { factoryConfig, LIVE_REFRESH_MS } from "./config";
import { fetchTickets, GitHubUnavailableError } from "./github";
import { nextLane } from "./lanes";
import type { LaneId, Priority, Ticket } from "./types";

/**
 * Every demo mode, in menu order. Both `?demo=` handling and the "Demo states" menu use this
 * list, so a mode added here shows up in the menu automatically.
 */
export const DEMO_MODES = [
  { id: "idle", name: "Idle", description: "Nothing in progress" },
  { id: "busy", name: "Busy", description: "Three projects with tickets in every lane" },
  { id: "stuck", name: "Stuck", description: "Two tickets need a human" },
  { id: "moving", name: "Moving", description: "A ticket moves to the next lane every 5 seconds" },
  { id: "crowded", name: "Crowded", description: "15 tickets waiting in Ready" },
  { id: "stale", name: "Stale", description: "A ticket without updates for 2 hours" },
  { id: "error", name: "Error", description: "GitHub can't be reached" },
] as const;
export type DemoMode = (typeof DEMO_MODES)[number]["id"];

export function parseDemoMode(value: string | null | undefined): DemoMode | null {
  return DEMO_MODES.find((mode) => mode.id === value)?.id ?? null;
}

/** The display name of a demo mode, e.g. "Busy". */
export function demoModeName(mode: DemoMode): string {
  return DEMO_MODES.find((entry) => entry.id === mode)!.name;
}

/** Where the page gets its tickets: GitHub, or fixed sample data in demo mode. */
export interface TicketSource {
  intervalMs: number;
  load: () => Promise<Ticket[]>;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const PLAYGROUND = "dark-factory-playground";
const VIEW = "dark-factory-view";
const DOCS = "dark-factory-docs";

type Spec = [project: string, number: number, title: string, lane: LaneId, priority: Priority, createdAgo: number, updatedAgo: number];

function build(specs: Spec[], now: number): Ticket[] {
  return specs.map(([project, number, title, lane, priority, createdAgo, updatedAgo]) => ({
    id: `${project}#${number}`,
    project,
    number,
    title,
    url: `https://github.com/${factoryConfig.owner}/${project}/issues/${number}`,
    lane,
    priority,
    state: lane === "done" || lane === "deploying" ? "closed" : "open",
    createdAt: new Date(now - createdAgo).toISOString(),
    updatedAt: new Date(now - updatedAgo).toISOString(),
  }));
}

const IDLE: Spec[] = [
  [PLAYGROUND, 14, "Add a contact form", "inbox", "p3", 5 * HOUR, 5 * HOUR],
  [VIEW, 6, "Show a favicon per project", "inbox", "p2", 2 * HOUR, 2 * HOUR],
  [PLAYGROUND, 11, "Dark mode toggle", "ready", "p2", 30 * HOUR, 3 * HOUR],
  [VIEW, 4, "Sound when a ticket is done", "ready", "p3", 20 * HOUR, 4 * HOUR],
  [PLAYGROUND, 9, "Fix broken footer link", "ready", "p1", 10 * HOUR, 1 * HOUR],
  [PLAYGROUND, 8, "Add About page", "done", "p2", 40 * HOUR, 6 * HOUR],
  [VIEW, 2, "Project setup", "done", "p2", 48 * HOUR, 9 * HOUR],
];

const BUSY: Spec[] = [
  [PLAYGROUND, 21, "Newsletter sign-up", "inbox", "p3", 1 * HOUR, 1 * HOUR],
  [DOCS, 5, "Document the deploy flow", "inbox", "p2", 3 * HOUR, 3 * HOUR],
  [VIEW, 9, "Show average cycle time", "ready", "p2", 26 * HOUR, 2 * HOUR],
  [PLAYGROUND, 18, "Fix layout on small screens", "ready", "p1", 4 * HOUR, 30 * MINUTE],
  [DOCS, 3, "Add a glossary", "ready", "p3", 50 * HOUR, 5 * HOUR],
  [PLAYGROUND, 17, "Search box on the blog", "in-progress", "p2", 8 * HOUR, 4 * MINUTE],
  [VIEW, 7, "Animated factory scene", "in-progress", "p1", 6 * HOUR, 2 * MINUTE],
  [DOCS, 2, "Getting started guide", "in-review", "p2", 12 * HOUR, 11 * MINUTE],
  [PLAYGROUND, 16, "RSS feed", "testing", "p2", 14 * HOUR, 7 * MINUTE],
  [VIEW, 5, "Lane counts in the title", "deploying", "p3", 18 * HOUR, 3 * MINUTE],
  [PLAYGROUND, 15, "Add About page", "done", "p2", 30 * HOUR, 2 * HOUR],
  [DOCS, 1, "Docs site setup", "done", "p2", 40 * HOUR, 5 * HOUR],
  [VIEW, 8, "Show who triaged a ticket", "needs-human", "p2", 9 * HOUR, 45 * MINUTE],
];

const STUCK: Spec[] = [
  [PLAYGROUND, 19, "Pay with a credit card", "needs-human", "p1", 7 * HOUR, 25 * MINUTE],
  [VIEW, 10, "Use the private repos too", "needs-human", "p2", 5 * HOUR, 50 * MINUTE],
  [PLAYGROUND, 20, "Add a sitemap", "ready", "p2", 3 * HOUR, 3 * HOUR],
  [VIEW, 11, "Keyboard shortcuts", "inbox", "p3", 1 * HOUR, 1 * HOUR],
  [PLAYGROUND, 15, "Add About page", "done", "p2", 30 * HOUR, 2 * HOUR],
];

const MOVING: Spec[] = [
  [PLAYGROUND, 30, "Add a contact form", "inbox", "p2", 2 * HOUR, 2 * HOUR],
  [VIEW, 12, "Show average cycle time", "ready", "p1", 5 * HOUR, 1 * HOUR],
  [DOCS, 6, "Add a glossary", "in-progress", "p2", 8 * HOUR, 10 * MINUTE],
  [PLAYGROUND, 29, "RSS feed", "in-review", "p3", 10 * HOUR, 5 * MINUTE],
];

/** One In progress ticket with no update for 2 hours: its worker has fallen asleep. */
const STALE: Spec[] = [
  [VIEW, 13, "Export the board as CSV", "in-progress", "p2", 9 * HOUR, 2 * HOUR],
  [PLAYGROUND, 22, "Add a 404 page", "ready", "p2", 6 * HOUR, 3 * HOUR],
  [DOCS, 7, "Explain the lanes", "inbox", "p3", 2 * HOUR, 2 * HOUR],
  [PLAYGROUND, 15, "Add About page", "done", "p2", 30 * HOUR, 4 * HOUR],
];

const CROWDED_READY_TITLES = [
  "Add a contact form",
  "Dark mode toggle",
  "Newsletter sign-up",
  "Add a sitemap",
  "Keyboard shortcuts",
  "Print stylesheet",
  "Show average cycle time",
  "Add a glossary",
  "Cookie-free analytics",
  "Search box on the blog",
  "RSS feed",
  "Lane counts in the title",
  "Translate the home page",
  "Add a 404 page",
  "Show build duration",
];

/** 15 tickets waiting in Ready (more than one room can show), plus a few elsewhere. */
const CROWDED: Spec[] = [
  ...CROWDED_READY_TITLES.map((title, i): Spec => {
    const project = [PLAYGROUND, VIEW, DOCS][i % 3];
    const priority = (["p1", "p2", "p3"] as const)[i % 3];
    return [project, 40 + i, title, "ready", priority, (20 + i) * HOUR, (1 + i) * HOUR];
  }),
  [PLAYGROUND, 38, "Add About page", "in-progress", "p2", 6 * HOUR, 3 * MINUTE],
  [VIEW, 37, "Show who triaged a ticket", "inbox", "p2", 1 * HOUR, 1 * HOUR],
  [DOCS, 36, "Docs site setup", "done", "p2", 30 * HOUR, 2 * HOUR],
];

export function demoTickets(mode: DemoMode, now: number): Ticket[] {
  switch (mode) {
    case "idle":
      return build(IDLE, now);
    case "busy":
    case "error":
      return build(BUSY, now);
    case "stuck":
      return build(STUCK, now);
    case "moving":
      return build(MOVING, now);
    case "crowded":
      return build(CROWDED, now);
    case "stale":
      return build(STALE, now);
  }
}

/** Moves one ticket to its next lane. `step` picks which one, round-robin. */
export function moveOneTicket(tickets: readonly Ticket[], step: number, now: number): Ticket[] {
  const movable = tickets.filter((ticket) => nextLane(ticket.lane) !== null);
  if (movable.length === 0) return [...tickets];
  const target = movable[step % movable.length];
  const lane = nextLane(target.lane) as LaneId;
  return tickets.map((ticket) =>
    ticket.id === target.id
      ? {
          ...ticket,
          lane,
          state: lane === "deploying" || lane === "done" ? "closed" : "open",
          updatedAt: new Date(now).toISOString(),
        }
      : ticket,
  );
}

export const MOVING_INTERVAL_MS = 5_000;
export const ERROR_DEMO_INTERVAL_MS = 5_000;

/** A demo source: fixed sample data, no GitHub calls. */
export function createDemoSource(mode: DemoMode, now: () => number = Date.now): TicketSource {
  if (mode === "error") {
    let loads = 0;
    return {
      intervalMs: ERROR_DEMO_INTERVAL_MS,
      load: async () => {
        loads += 1;
        if (loads > 1) throw new GitHubUnavailableError();
        return demoTickets("error", now());
      },
    };
  }
  if (mode === "moving") {
    let tickets: Ticket[] | null = null;
    let step = 0;
    return {
      intervalMs: MOVING_INTERVAL_MS,
      load: async () => {
        if (tickets === null) {
          tickets = demoTickets("moving", now());
        } else {
          const moved = moveOneTicket(tickets, step, now());
          step += 1;
          // Start over once everything has reached Done.
          tickets = moved.every((ticket) => nextLane(ticket.lane) === null) ? demoTickets("moving", now()) : moved;
        }
        return tickets;
      },
    };
  }
  return { intervalMs: LIVE_REFRESH_MS, load: async () => demoTickets(mode, now()) };
}

export function createLiveSource(): TicketSource {
  return { intervalMs: LIVE_REFRESH_MS, load: () => fetchTickets() };
}
