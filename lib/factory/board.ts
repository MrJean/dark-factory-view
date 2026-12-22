import { ACTIVE_LANES, LANES, WAITING_LANES, type Lane } from "./lanes";
import type { Priority, Ticket } from "./types";

const PRIORITY_RANK: Record<Priority, number> = { p1: 1, p2: 2, p3: 3 };

/** Ready order: p1, p2, p3, then oldest (earliest created) first. */
export function compareReady(a: Ticket, b: Ticket): number {
  const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (byPriority !== 0) return byPriority;
  const byAge = Date.parse(a.createdAt) - Date.parse(b.createdAt);
  if (byAge !== 0) return byAge;
  return a.id.localeCompare(b.id);
}

/** Order for the other lanes: most recently updated first. */
export function compareRecent(a: Ticket, b: Ticket): number {
  const byUpdate = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  if (byUpdate !== 0) return byUpdate;
  return a.id.localeCompare(b.id);
}

export interface LaneGroup {
  lane: Lane;
  tickets: Ticket[];
}

/** Every lane, in order, with its sorted tickets (empty lanes included). */
export function groupByLane(tickets: readonly Ticket[]): LaneGroup[] {
  return LANES.map((lane) => ({
    lane,
    tickets: tickets
      .filter((ticket) => ticket.lane === lane.id)
      .sort(lane.id === "ready" ? compareReady : compareRecent),
  }));
}

export interface BoardSummary {
  /** True when nothing is In progress, In review, Testing or Deploying. */
  idle: boolean;
  /** Tickets the factory is working on, in lane order. */
  active: Ticket[];
  /** Number of tickets in Inbox or Ready. */
  waiting: number;
  /** Number of tickets in Needs human. */
  needsHuman: number;
}

export function summarize(tickets: readonly Ticket[]): BoardSummary {
  const active = groupByLane(tickets)
    .filter((group) => ACTIVE_LANES.includes(group.lane.id))
    .flatMap((group) => group.tickets);
  return {
    idle: active.length === 0,
    active,
    waiting: tickets.filter((ticket) => WAITING_LANES.includes(ticket.lane)).length,
    needsHuman: tickets.filter((ticket) => ticket.lane === "needs-human").length,
  };
}
