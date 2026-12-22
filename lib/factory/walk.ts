import { roomContents, type RoomContents } from "./scene";
import {
  LIFT,
  ROOM_BY_LANE,
  ROOM_HEADER_HEIGHT,
  WORKER_HEIGHT,
  WORKER_WIDTH,
  workerSlot,
  type Floor,
  type RoomLayout,
} from "./scene-layout";
import type { LaneId, Ticket } from "./types";

/**
 * Workers walking between rooms. Everything here is pure: positions come from scene-layout.ts
 * and time is passed in (milliseconds, any monotonic clock).
 *
 * A worker's position is its feet: the x centre and the bottom of its sprite.
 */

/** No walk takes longer than this, however far it goes. */
export const MAX_WALK_MS = 4_000;
/** Walking speed in scene units per millisecond; long walks speed up to stay within MAX_WALK_MS. */
export const WALK_SPEED = 0.3;
/** How long a new ticket takes to drop through the Inbox hatch. */
export const DROP_MS = 600;
/** How long a ticket that left the data takes to fade out. */
export const FADE_MS = 600;

export interface Point {
  x: number;
  y: number;
}

/** Where a worker is: in a room, stepping through its door, on a floor's walkway, or in the lift. */
export type Place =
  | { kind: "room"; lane: LaneId }
  | { kind: "door"; lane: LaneId }
  | { kind: "walkway"; floor: Floor }
  | { kind: "lift" };

/** A point on a route. `place` is where the worker is while walking towards this point. */
export interface Waypoint extends Point {
  place: Place;
}

export interface Walk {
  /** The room the worker is walking to. */
  lane: LaneId;
  /** Where it stops in that room. */
  target: Point;
  /** True when the room is full: the worker disappears at the door. */
  hideOnArrival: boolean;
  /** "drop" while falling through the Inbox hatch. */
  kind: "walk" | "drop";
  waypoints: Waypoint[];
  startedAt: number;
  durationMs: number;
}

export interface WalkPosition {
  point: Point;
  place: Place;
  done: boolean;
}

/** The feet position of worker slot `index` in a room. */
export function slotPoint(room: RoomLayout, index: number): Point {
  const slot = workerSlot(room, index);
  return { x: slot.x + WORKER_WIDTH / 2, y: slot.y + WORKER_HEIGHT };
}

/** Just inside a room's door, standing on the room floor. */
export function doorPoint(room: RoomLayout): Point {
  return { x: room.door.walkwayPoint.x, y: room.door.y + room.door.height };
}

/** Where a new Inbox worker starts: in the ceiling hatch, above its slot. */
export function hatchPoint(target: Point): Point {
  return { x: target.x, y: ROOM_BY_LANE.inbox.y + ROOM_HEADER_HEIGHT };
}

/** From a floor's walkway into a room: along the walkway (and up or down in the lift), then in through the door. */
function fromWalkway(floor: Floor, room: RoomLayout, target: Point): Waypoint[] {
  const lift: Waypoint[] =
    floor === room.floor
      ? []
      : [
          { ...LIFT.stops[floor], place: { kind: "walkway", floor } },
          { ...LIFT.stops[room.floor], place: { kind: "lift" } },
        ];
  return [
    ...lift,
    { ...room.door.walkwayPoint, place: { kind: "walkway", floor: room.floor } },
    { ...doorPoint(room), place: { kind: "door", lane: room.lane } },
    { ...target, place: { kind: "room", lane: room.lane } },
  ];
}

/**
 * The waypoints from `from` (at `place`) to `target` in the room of lane `to`: out through the
 * current room's door, along the walkway, by lift if the floors differ, along the other walkway
 * and in through the new room's door. The first waypoint is the start.
 */
export function route(from: Point, place: Place, to: LaneId, target: Point): Waypoint[] {
  const room = ROOM_BY_LANE[to];
  const start: Waypoint = { ...from, place };
  let rest: Waypoint[];
  switch (place.kind) {
    case "room": {
      if (place.lane === to) {
        rest = [{ ...target, place }];
        break;
      }
      const current = ROOM_BY_LANE[place.lane];
      rest = [
        { ...doorPoint(current), place },
        { ...current.door.walkwayPoint, place: { kind: "door", lane: place.lane } },
        ...fromWalkway(current.floor, room, target),
      ];
      break;
    }
    case "door": {
      const current = ROOM_BY_LANE[place.lane];
      rest =
        place.lane === to
          ? [
              { ...doorPoint(room), place },
              { ...target, place: { kind: "room", lane: to } },
            ]
          : [{ ...current.door.walkwayPoint, place }, ...fromWalkway(current.floor, room, target)];
      break;
    }
    case "walkway":
      rest = fromWalkway(place.floor, room, target);
      break;
    case "lift":
      rest = [{ ...LIFT.stops[room.floor], place }, ...fromWalkway(room.floor, room, target)];
      break;
  }
  // Drop points the worker is already standing on.
  const points: Waypoint[] = [start];
  for (const point of rest) {
    const last = points[points.length - 1];
    if (point.x !== last.x || point.y !== last.y) points.push(point);
  }
  return points;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function routeLength(waypoints: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) total += distance(waypoints[i - 1], waypoints[i]);
  return total;
}

/** How long walking a route takes: at walking speed, but never more than MAX_WALK_MS. */
export function walkDuration(waypoints: readonly Point[]): number {
  return Math.min(MAX_WALK_MS, routeLength(waypoints) / WALK_SPEED);
}

export function startWalk(
  from: Point,
  place: Place,
  lane: LaneId,
  target: Point,
  now: number,
  hideOnArrival = false,
): Walk {
  const waypoints = route(from, place, lane, target);
  return { lane, target, hideOnArrival, kind: "walk", waypoints, startedAt: now, durationMs: walkDuration(waypoints) };
}

/** A new Inbox ticket dropping through the hatch to its slot. */
export function startDrop(target: Point, now: number): Walk {
  const place: Place = { kind: "room", lane: "inbox" };
  return {
    lane: "inbox",
    target,
    hideOnArrival: false,
    kind: "drop",
    waypoints: [
      { ...hatchPoint(target), place },
      { ...target, place },
    ],
    startedAt: now,
    durationMs: DROP_MS,
  };
}

export function walkDone(walk: Walk, now: number): boolean {
  return now >= walk.startedAt + walk.durationMs;
}

/** Where a walking worker is at time `now`, moving at a steady speed along its route. */
export function walkPosition(walk: Walk, now: number): WalkPosition {
  const { waypoints } = walk;
  const last = waypoints[waypoints.length - 1];
  if (walkDone(walk, now) || waypoints.length < 2) return { point: { x: last.x, y: last.y }, place: last.place, done: true };
  const progress = Math.max(0, (now - walk.startedAt) / walk.durationMs);
  let remaining = progress * routeLength(waypoints);
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i];
    const length = distance(a, b);
    if (remaining <= length) {
      const t = length === 0 ? 1 : remaining / length;
      return { point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, place: b.place, done: false };
    }
    remaining -= length;
  }
  return { point: { x: last.x, y: last.y }, place: last.place, done: false };
}

/** A worker whose ticket left the data, fading out where it was. */
export interface Leaving {
  ticket: Ticket;
  point: Point;
  startedAt: number;
}

/** The moving parts of the scene: which workers are walking and which are fading out. */
export interface Motion {
  /** The tickets this motion was worked out for. */
  tickets: readonly Ticket[];
  walks: ReadonlyMap<string, Walk>;
  leaving: ReadonlyMap<string, Leaving>;
  /** Set when the tab was hidden since the last data: the next data is shown without walking. */
  snapNext: boolean;
}

/** On first load every worker is in its room, with nothing moving. */
export function initialMotion(tickets: readonly Ticket[]): Motion {
  return { tickets, walks: new Map(), leaving: new Map(), snapNext: false };
}

interface Placement {
  point: Point;
  /** False when the worker is not drawn (behind the room's "+N" sign): it stands at the door. */
  visible: boolean;
}

function placement(rooms: readonly RoomContents[], ticket: Ticket): Placement {
  const contents = rooms.find((room) => room.lane.id === ticket.lane) as RoomContents;
  const index = contents.workers.findIndex((worker) => worker.id === ticket.id);
  return index >= 0
    ? { point: slotPoint(contents.room, index), visible: true }
    : { point: doorPoint(contents.room), visible: false };
}

function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Works out what moves when the tickets change. Workers whose ticket changed lane walk to
 * the new room (from wherever they are, if already walking), new Inbox tickets drop in through
 * the hatch, new tickets in other lanes appear directly, and tickets that left fade out.
 * With `animate: false` (or after the tab was hidden) everything is shown directly in its room.
 */
export function updateMotion(
  motion: Motion,
  tickets: readonly Ticket[],
  now: number,
  { animate }: { animate: boolean },
): Motion {
  if (!animate || motion.snapNext) return initialMotion(tickets);

  const before = roomContents(motion.tickets);
  const after = roomContents(tickets);
  const previous = new Map(motion.tickets.map((ticket) => [ticket.id, ticket]));
  const walks = new Map<string, Walk>();

  for (const ticket of tickets) {
    const target = placement(after, ticket);
    const walking = motion.walks.get(ticket.id);
    const old = previous.get(ticket.id);
    if (walking && !walkDone(walking, now)) {
      if (walking.lane === ticket.lane && samePoint(walking.target, target.point)) {
        walks.set(ticket.id, walking);
      } else {
        // Go on from where it is now to the newest room.
        const position = walkPosition(walking, now);
        walks.set(ticket.id, startWalk(position.point, position.place, ticket.lane, target.point, now, !target.visible));
      }
    } else if (!old) {
      if (ticket.lane === "inbox" && target.visible) walks.set(ticket.id, startDrop(target.point, now));
    } else if (old.lane !== ticket.lane) {
      const from = placement(before, old);
      const place: Place = { kind: "room", lane: old.lane };
      walks.set(ticket.id, startWalk(from.point, place, ticket.lane, target.point, now, !target.visible));
    }
  }

  const current = new Set(tickets.map((ticket) => ticket.id));
  const leaving = new Map([...motion.leaving].filter(([id, item]) => !current.has(id) && now < item.startedAt + FADE_MS));
  for (const old of motion.tickets) {
    if (current.has(old.id)) continue;
    const walking = motion.walks.get(old.id);
    if (walking && !walkDone(walking, now)) {
      leaving.set(old.id, { ticket: old, point: walkPosition(walking, now).point, startedAt: now });
    } else {
      const from = placement(before, old);
      if (from.visible) leaving.set(old.id, { ticket: old, point: from.point, startedAt: now });
    }
  }

  return { tickets, walks, leaving, snapNext: false };
}

/** Drops finished walks and fades. Returns the same object when nothing finished. */
export function pruneMotion(motion: Motion, now: number): Motion {
  const walks = [...motion.walks].filter(([, walk]) => !walkDone(walk, now));
  const leaving = [...motion.leaving].filter(([, item]) => now < item.startedAt + FADE_MS);
  if (walks.length === motion.walks.size && leaving.length === motion.leaving.size) return motion;
  return { ...motion, walks: new Map(walks), leaving: new Map(leaving) };
}

/** Stops everything moving: workers appear directly in their current rooms. */
export function settleMotion(motion: Motion, { snapNext }: { snapNext: boolean }): Motion {
  return { ...motion, walks: new Map(), leaving: new Map(), snapNext: motion.snapNext || snapNext };
}
