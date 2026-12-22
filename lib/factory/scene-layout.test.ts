import { describe, expect, it } from "vitest";
import { LANES } from "./lanes";
import {
  LIFT,
  MAX_WORKERS_PER_ROOM,
  ROOM_BY_LANE,
  ROOMS,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  SIGN,
  SIGN_COLUMNS,
  SIGN_ROWS,
  signEntrySlot,
  WALKWAYS,
  WALL,
  WORKER_HEIGHT,
  WORKER_WIDTH,
  workerSlot,
  type Rect,
} from "./scene-layout";

function inside(inner: Rect, outer: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

const scene: Rect = { x: 0, y: 0, width: SCENE_WIDTH, height: SCENE_HEIGHT };

describe("scene layout", () => {
  it("has one room per lane: top floor Inbox..In review, bottom floor Testing..Needs human", () => {
    expect(ROOMS).toHaveLength(8);
    expect(new Set(ROOMS.map((r) => r.lane))).toEqual(new Set(LANES.map((l) => l.id)));
    const floor = (f: number) =>
      ROOMS.filter((r) => r.floor === f)
        .sort((a, b) => a.x - b.x)
        .map((r) => r.lane);
    expect(floor(0)).toEqual(["inbox", "ready", "in-progress", "in-review"]);
    expect(floor(1)).toEqual(["testing", "deploying", "done", "needs-human"]);
    expect(ROOM_BY_LANE.testing.y).toBeGreaterThan(ROOM_BY_LANE.inbox.y);
  });

  it("keeps rooms inside the scene without overlapping", () => {
    for (const room of ROOMS) {
      expect(inside(room, scene)).toBe(true);
      for (const other of ROOMS) if (other !== room) expect(overlaps(room, other)).toBe(false);
    }
  });

  it("gives each room one door on its walkway", () => {
    for (const room of ROOMS) {
      expect(inside(room.door, room)).toBe(true);
      expect(room.door.y + room.door.height).toBe(room.y + room.height);
      const walkway = WALKWAYS.find((w) => w.floor === room.floor)!;
      expect(room.door.walkwayPoint.y).toBe(walkway.floorY);
      expect(room.door.walkwayPoint.x).toBeGreaterThanOrEqual(walkway.x);
      expect(room.door.walkwayPoint.x).toBeLessThanOrEqual(walkway.x + walkway.width);
    }
  });

  it("has one walkway per floor running under its rooms to the lift at the right end", () => {
    expect(WALKWAYS.map((w) => w.floor)).toEqual([0, 1]);
    for (const walkway of WALKWAYS) {
      expect(inside(walkway, scene)).toBe(true);
      expect(walkway.x + walkway.width).toBe(LIFT.x);
    }
    for (const room of ROOMS) expect(room.x + room.width).toBeLessThanOrEqual(LIFT.x);
    expect(inside(LIFT, scene)).toBe(true);
    expect(LIFT.stops[0].y).toBe(WALKWAYS[0].floorY);
    expect(LIFT.stops[1].y).toBe(WALKWAYS[1].floorY);
    expect(LIFT.y).toBeLessThanOrEqual(WALKWAYS[0].y);
    expect(LIFT.y + LIFT.height).toBeGreaterThanOrEqual(WALKWAYS[1].floorY);
    expect(inside(LIFT.car, LIFT)).toBe(true);
  });

  it("puts the status sign inside the scene, above the rooms, with room for every sign entry", () => {
    expect(inside(SIGN, scene)).toBe(true);
    for (const room of ROOMS) expect(overlaps(SIGN, room)).toBe(false);
    expect(overlaps(SIGN, LIFT)).toBe(false);
    for (let i = 0; i < SIGN_COLUMNS * SIGN_ROWS; i += 1) {
      const { x, y } = signEntrySlot(i);
      expect(x).toBeGreaterThan(SIGN.x);
      expect(x + 200).toBeLessThanOrEqual(SIGN.x + SIGN.width);
      expect(y - 10).toBeGreaterThan(SIGN.y);
      expect(y).toBeLessThan(SIGN.y + SIGN.height);
    }
  });

  it("fits 12 workers and their labels inside the room walls, clear of the door", () => {
    const labelHeight = 16;
    for (const room of ROOMS) {
      const interior: Rect = {
        x: room.x + WALL,
        y: room.y + WALL,
        width: room.width - 2 * WALL,
        height: room.height - WALL,
      };
      const slots: Rect[] = [];
      for (let i = 0; i < MAX_WORKERS_PER_ROOM; i += 1) {
        const { x, y } = workerSlot(room, i);
        const slot = { x, y, width: WORKER_WIDTH, height: WORKER_HEIGHT + labelHeight };
        expect(inside(slot, interior)).toBe(true);
        expect(overlaps(slot, room.door)).toBe(false);
        for (const other of slots) expect(overlaps(slot, other)).toBe(false);
        slots.push(slot);
      }
    }
  });
});
