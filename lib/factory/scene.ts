import { groupByLane, summarize } from "./board";
import { ACTIVE_LANES, type Lane } from "./lanes";
import { MAX_WORKERS_PER_ROOM, ROOM_BY_LANE, SIGN_COLUMNS, SIGN_ROWS, type RoomLayout } from "./scene-layout";
import type { LaneId, Ticket } from "./types";

/** What the workers in a room do, on a loop. Every room has its own. */
export type RoomAnimation =
  | "look-around"
  | "queue"
  | "build"
  | "inspect"
  | "obstacle-course"
  | "board-rocket"
  | "cheer"
  | "wave-flag";

export const ROOM_ANIMATION: Readonly<Record<LaneId, RoomAnimation>> = {
  inbox: "look-around",
  ready: "queue",
  "in-progress": "build",
  "in-review": "inspect",
  testing: "obstacle-course",
  deploying: "board-rocket",
  done: "cheer",
  "needs-human": "wave-flag",
};

/**
 * Rooms with a shared station (the inspector in In review, the rocket in Deploying).
 * The station stands in the slot after the last worker, so these rooms draw one worker fewer.
 */
export const STATION_LANES: readonly LaneId[] = ["in-review", "deploying"];

export interface RoomContents {
  lane: Lane;
  room: RoomLayout;
  animation: RoomAnimation;
  /** Every ticket in the lane. */
  count: number;
  /** The tickets drawn as workers, in lane order (Ready: p1, p2, p3, then oldest first). */
  workers: Ticket[];
  /** Tickets not drawn, shown as a "+N" sign. */
  overflow: number;
  /** True when the room has a station after its workers. */
  station: boolean;
}

/** What each of the 8 rooms shows, in lane order. */
export function roomContents(tickets: readonly Ticket[], max: number = MAX_WORKERS_PER_ROOM): RoomContents[] {
  return groupByLane(tickets).map(({ lane, tickets: laneTickets }) => {
    const station = STATION_LANES.includes(lane.id);
    const cap = station ? Math.max(0, max - 1) : max;
    return {
      lane,
      room: ROOM_BY_LANE[lane.id],
      animation: ROOM_ANIMATION[lane.id],
      count: laneTickets.length,
      workers: laneTickets.slice(0, cap),
      overflow: Math.max(0, laneTickets.length - cap),
      station,
    };
  });
}

export interface SignContents {
  status: "Working on" | "Idle";
  /** Active tickets listed on the sign, in lane order. */
  tickets: Ticket[];
  /** Active tickets that did not fit, shown as "+N more". */
  overflow: number;
  /** Tickets in Inbox or Ready. */
  waiting: number;
}

/** What the status sign in the scene says. */
export function signContents(tickets: readonly Ticket[], capacity: number = SIGN_COLUMNS * SIGN_ROWS): SignContents {
  const summary = summarize(tickets);
  const fits = summary.active.length <= capacity;
  const shown = fits ? summary.active : summary.active.slice(0, Math.max(0, capacity - 1));
  return {
    status: summary.idle ? "Idle" : "Working on",
    tickets: shown,
    overflow: summary.active.length - shown.length,
    waiting: summary.waiting,
  };
}

/** A worker in an active lane with no update for this long looks asleep. */
export const STALE_AFTER_MS = 60 * 60_000;

/**
 * True when the ticket is In progress, In review, Testing or Deploying and has had no update
 * for 60 minutes or more.
 */
export function isStale(ticket: Ticket, now: number, after: number = STALE_AFTER_MS): boolean {
  if (!ACTIVE_LANES.includes(ticket.lane)) return false;
  const updated = Date.parse(ticket.updatedAt);
  return Number.isFinite(updated) && now - updated >= after;
}

export interface SceneMood {
  /** Nothing in the working lanes: the lights dim and the machines sleep. */
  idle: boolean;
  /** At least one ticket needs a human: the warning light is on. */
  warning: boolean;
  /** Ids of the tickets whose workers look asleep. */
  stale: ReadonlySet<string>;
}

/** The mood of the whole scene, from the tickets and the current time. */
export function sceneMood(tickets: readonly Ticket[], now: number): SceneMood {
  return {
    idle: !tickets.some((ticket) => ACTIVE_LANES.includes(ticket.lane)),
    warning: tickets.some((ticket) => ticket.lane === "needs-human"),
    stale: new Set(tickets.filter((ticket) => isStale(ticket, now)).map((ticket) => ticket.id)),
  };
}
