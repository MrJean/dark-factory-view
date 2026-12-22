import { describe, expect, it } from "vitest";
import { demoTickets, moveOneTicket } from "./demo";
import { LIFT, MAX_WORKERS_PER_ROOM, ROOM_BY_LANE, WALKWAYS } from "./scene-layout";
import { roomContents } from "./scene";
import type { LaneId, Ticket } from "./types";
import {
  DROP_MS,
  FADE_MS,
  MAX_WALK_MS,
  WALK_SPEED,
  doorPoint,
  hatchPoint,
  initialMotion,
  pruneMotion,
  route,
  routeLength,
  settleMotion,
  slotPoint,
  startWalk,
  updateMotion,
  walkDone,
  walkPosition,
  type Place,
  type Waypoint,
} from "./walk";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const ANIMATE = { animate: true };

function inRoom(lane: LaneId): Place {
  return { kind: "room", lane };
}

function points(waypoints: readonly Waypoint[]) {
  return waypoints.map(({ x, y }) => ({ x, y }));
}

function withLane(tickets: readonly Ticket[], id: string, lane: LaneId): Ticket[] {
  return tickets.map((ticket) => (ticket.id === id ? { ...ticket, lane } : ticket));
}

function ticket(id: number, lane: LaneId): Ticket {
  return {
    id: `p#${id}`,
    project: "p",
    number: id,
    title: `Ticket ${id}`,
    url: `https://example.com/${id}`,
    lane,
    priority: "p2",
    state: "open",
    createdAt: new Date(NOW - id * 1000).toISOString(),
    updatedAt: new Date(NOW).toISOString(),
  };
}

describe("route", () => {
  it("same floor: out of the door, along the walkway, in through the new door", () => {
    const from = ROOM_BY_LANE.ready;
    const to = ROOM_BY_LANE["in-review"];
    const start = slotPoint(from, 0);
    const end = slotPoint(to, 1);
    const waypoints = route(start, inRoom("ready"), "in-review", end);
    expect(points(waypoints)).toEqual([
      start,
      doorPoint(from),
      from.door.walkwayPoint,
      to.door.walkwayPoint,
      doorPoint(to),
      end,
    ]);
    expect(waypoints.map((point) => point.place.kind)).toEqual(["room", "room", "door", "walkway", "door", "room"]);
    // Along the top floor's walkway, never the lift.
    expect(from.door.walkwayPoint.y).toBe(WALKWAYS[0].floorY);
    expect(to.door.walkwayPoint.y).toBe(WALKWAYS[0].floorY);
    expect(waypoints.some((point) => point.place.kind === "lift")).toBe(false);
  });

  it("between floors: along the walkway to the lift, down, and along the other walkway", () => {
    const from = ROOM_BY_LANE["in-review"];
    const to = ROOM_BY_LANE.testing;
    const start = slotPoint(from, 0);
    const end = slotPoint(to, 0);
    const waypoints = route(start, inRoom("in-review"), "testing", end);
    expect(points(waypoints)).toEqual([
      start,
      doorPoint(from),
      from.door.walkwayPoint,
      LIFT.stops[0],
      LIFT.stops[1],
      to.door.walkwayPoint,
      doorPoint(to),
      end,
    ]);
    expect(waypoints.map((point) => point.place.kind)).toEqual([
      "room",
      "room",
      "door",
      "walkway",
      "lift",
      "walkway",
      "door",
      "room",
    ]);
    expect(LIFT.stops[0].y).toBe(WALKWAYS[0].floorY);
    expect(LIFT.stops[1].y).toBe(WALKWAYS[1].floorY);
  });

  it("from the walkway or the lift, it carries on without going back to the old room", () => {
    const to = ROOM_BY_LANE.done;
    const end = slotPoint(to, 0);
    const onWalkway = { x: 300, y: WALKWAYS[0].floorY };
    expect(points(route(onWalkway, { kind: "walkway", floor: 0 }, "done", end))).toEqual([
      onWalkway,
      LIFT.stops[0],
      LIFT.stops[1],
      to.door.walkwayPoint,
      doorPoint(to),
      end,
    ]);
    const inLift = { x: LIFT.stops[0].x, y: (LIFT.stops[0].y + LIFT.stops[1].y) / 2 };
    expect(points(route(inLift, { kind: "lift" }, "ready", slotPoint(ROOM_BY_LANE.ready, 0)))).toEqual([
      inLift,
      LIFT.stops[0],
      ROOM_BY_LANE.ready.door.walkwayPoint,
      doorPoint(ROOM_BY_LANE.ready),
      slotPoint(ROOM_BY_LANE.ready, 0),
    ]);
  });
});

describe("walks", () => {
  it("takes at most 4 seconds, however far it goes", () => {
    const walk = startWalk(slotPoint(ROOM_BY_LANE.inbox, 0), inRoom("inbox"), "needs-human", slotPoint(ROOM_BY_LANE["needs-human"], 11), 0);
    // At walking speed this route would take longer than the limit.
    expect(routeLength(walk.waypoints) / WALK_SPEED).toBeGreaterThan(MAX_WALK_MS);
    expect(walk.durationMs).toBeLessThanOrEqual(MAX_WALK_MS);
    expect(walkDone(walk, MAX_WALK_MS)).toBe(true);
    expect(walkPosition(walk, MAX_WALK_MS)).toMatchObject({ point: slotPoint(ROOM_BY_LANE["needs-human"], 11), done: true });
  });

  it("moves steadily along the route", () => {
    const walk = startWalk(slotPoint(ROOM_BY_LANE.ready, 0), inRoom("ready"), "testing", slotPoint(ROOM_BY_LANE.testing, 0), 1000);
    expect(walkPosition(walk, 1000).point).toEqual(slotPoint(ROOM_BY_LANE.ready, 0));
    const middle = walkPosition(walk, 1000 + walk.durationMs / 2);
    expect(middle.done).toBe(false);
    // Halfway along a top-floor -> lift -> bottom-floor route is on the walkway or in the lift.
    expect(["walkway", "lift"]).toContain(middle.place.kind);
  });
});

describe("updateMotion", () => {
  it("first load: nothing walks", () => {
    const motion = initialMotion(demoTickets("moving", NOW));
    expect(motion.walks.size).toBe(0);
    expect(motion.leaving.size).toBe(0);
  });

  it("a ticket that changes lane walks from its old slot to its new room", () => {
    const before = demoTickets("moving", NOW);
    const after = moveOneTicket(before, 0, NOW);
    const moved = after.find((t, i) => t.lane !== before[i].lane) as Ticket;
    const motion = updateMotion(initialMotion(before), after, 0, ANIMATE);
    expect([...motion.walks.keys()]).toEqual([moved.id]);
    const walk = motion.walks.get(moved.id)!;
    expect(walk.lane).toBe(moved.lane);
    expect(walk.waypoints[0]).toMatchObject(slotPoint(ROOM_BY_LANE.inbox, 0));
    expect(walk.durationMs).toBeLessThanOrEqual(MAX_WALK_MS);
  });

  it("a lane change during a walk carries on from the current position to the newest room", () => {
    const t1 = [ticket(1, "in-progress")];
    const first = updateMotion(initialMotion(t1), withLane(t1, "p#1", "in-review"), 0, ANIMATE);
    const walk = first.walks.get("p#1")!;
    const halfway = walk.durationMs / 2;
    const position = walkPosition(walk, halfway);

    const second = updateMotion(first, withLane(t1, "p#1", "testing"), halfway, ANIMATE);
    const retarget = second.walks.get("p#1")!;
    expect(retarget.lane).toBe("testing");
    expect(retarget.startedAt).toBe(halfway);
    expect(retarget.waypoints[0]).toMatchObject(position.point);
    expect(retarget.waypoints[0].place).toEqual(position.place);
    // It does not go back into the old room: straight on to the lift and down.
    expect(retarget.waypoints.some((p) => p.place.kind === "room" && p.place.lane !== "testing")).toBe(false);
    expect(points(retarget.waypoints).slice(-3)).toEqual([
      ROOM_BY_LANE.testing.door.walkwayPoint,
      doorPoint(ROOM_BY_LANE.testing),
      slotPoint(ROOM_BY_LANE.testing, 0),
    ]);
    expect(retarget.durationMs).toBeLessThanOrEqual(MAX_WALK_MS);
  });

  it("a worker hidden behind '+N' starts at the door; one entering a full room disappears at the door", () => {
    const crowded = Array.from({ length: MAX_WORKERS_PER_ROOM + 1 }, (_, i) => ticket(i + 1, "ready"));
    // Ready is oldest first, so the newest ticket is the one behind the "+1" sign.
    const ready = roomContents(crowded).find((room) => room.lane.id === "ready")!;
    expect(ready.overflow).toBe(1);
    const hidden = crowded.find((t) => !ready.workers.includes(t))!;
    const motion = updateMotion(initialMotion(crowded), withLane(crowded, hidden.id, "in-progress"), 0, ANIMATE);
    expect(motion.walks.get(hidden.id)!.waypoints[0]).toMatchObject(doorPoint(ROOM_BY_LANE.ready));

    // Ready is already full, and the newcomer is the newest ticket, so it is not drawn there.
    const full = [...crowded.slice(0, MAX_WORKERS_PER_ROOM), ticket(0, "inbox")];
    const entering = updateMotion(initialMotion(full), withLane(full, "p#0", "ready"), 0, ANIMATE).walks.get("p#0")!;
    expect(entering.hideOnArrival).toBe(true);
    expect(entering.target).toEqual(doorPoint(ROOM_BY_LANE.ready));
  });

  it("a new Inbox ticket drops through the hatch; a new ticket elsewhere appears directly", () => {
    const start = [ticket(1, "ready")];
    const motion = updateMotion(initialMotion(start), [...start, ticket(2, "inbox"), ticket(3, "testing")], 0, ANIMATE);
    const drop = motion.walks.get("p#2")!;
    expect(drop.kind).toBe("drop");
    expect(drop.durationMs).toBe(DROP_MS);
    expect(drop.waypoints[0]).toMatchObject(hatchPoint(slotPoint(ROOM_BY_LANE.inbox, 0)));
    expect(motion.walks.has("p#3")).toBe(false);
  });

  it("a ticket that leaves the data fades out where it stood", () => {
    const start = [ticket(1, "done"), ticket(2, "ready")];
    const motion = updateMotion(initialMotion(start), [start[1]], 0, ANIMATE);
    expect(motion.leaving.get("p#1")).toMatchObject({ point: slotPoint(ROOM_BY_LANE.done, 0), startedAt: 0 });
    expect(pruneMotion(motion, FADE_MS).leaving.size).toBe(0);
  });

  it("without animation, or after the tab was hidden, workers appear directly in their rooms", () => {
    const before = [ticket(1, "inbox")];
    const after = withLane(before, "p#1", "testing");
    expect(updateMotion(initialMotion(before), after, 0, { animate: false }).walks.size).toBe(0);

    const walking = updateMotion(initialMotion(before), withLane(before, "p#1", "ready"), 0, ANIMATE);
    const settled = settleMotion(walking, { snapNext: true });
    expect(settled.walks.size).toBe(0);
    const next = updateMotion(settled, after, 10, ANIMATE);
    expect(next.walks.size).toBe(0);
    expect(next.snapNext).toBe(false);
    // Later changes walk again.
    expect(updateMotion(next, withLane(after, "p#1", "deploying"), 20, ANIMATE).walks.size).toBe(1);
  });

  it("prunes walks once they arrive", () => {
    const before = [ticket(1, "inbox")];
    const motion = updateMotion(initialMotion(before), withLane(before, "p#1", "ready"), 0, ANIMATE);
    expect(pruneMotion(motion, 1)).toBe(motion);
    expect(pruneMotion(motion, MAX_WALK_MS).walks.size).toBe(0);
  });
});
