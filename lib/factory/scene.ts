import { groupByLane } from "./board";
import type { Lane } from "./lanes";
import { MAX_WORKERS_PER_ROOM, ROOM_BY_LANE, type RoomLayout } from "./scene-layout";
import type { Ticket } from "./types";

export interface RoomContents {
  lane: Lane;
  room: RoomLayout;
  /** Every ticket in the lane. */
  count: number;
  /** The tickets drawn as workers, in lane order (at most MAX_WORKERS_PER_ROOM). */
  workers: Ticket[];
  /** Tickets not drawn, shown as a "+N" sign. */
  overflow: number;
}

/** What each of the 8 rooms shows, in lane order. */
export function roomContents(tickets: readonly Ticket[], max: number = MAX_WORKERS_PER_ROOM): RoomContents[] {
  return groupByLane(tickets).map(({ lane, tickets: laneTickets }) => ({
    lane,
    room: ROOM_BY_LANE[lane.id],
    count: laneTickets.length,
    workers: laneTickets.slice(0, max),
    overflow: Math.max(0, laneTickets.length - max),
  }));
}
