import type { LaneId } from "./types";

/**
 * Positions of everything in the factory scene, in scene units (the SVG viewBox).
 * The scene is a side view of two floors. Each floor has four rooms in a row with one
 * walkway running underneath them; each room has one door onto that walkway, and one
 * lift at the right-hand end connects the two walkways.
 *
 * Keep every coordinate here: walking animations use the same positions.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Floor = 0 | 1;

export interface DoorLayout extends Rect {
  /** Where a worker stands on the walkway to go through this door (x centre, walkway floor y). */
  walkwayPoint: { x: number; y: number };
}

export interface RoomLayout extends Rect {
  lane: LaneId;
  floor: Floor;
  /** Position from the left on its floor, 0-3. */
  column: number;
  door: DoorLayout;
}

export interface WalkwayLayout extends Rect {
  floor: Floor;
  /** The y coordinate workers' feet are on while walking. */
  floorY: number;
}

export interface LiftLayout extends Rect {
  /** The lift car, drawn at its resting position (top floor). */
  car: Rect;
  /** Where the lift stops on each floor: the walkway floor y it lines up with. */
  stops: Record<Floor, { x: number; y: number }>;
}

export const SCENE_PADDING = 16;
export const ROOM_WIDTH = 250;
export const ROOM_HEIGHT = 200;
export const WALL = 6;
export const ROOM_HEADER_HEIGHT = 36;
export const WALKWAY_HEIGHT = 34;
export const SLAB_HEIGHT = 12;
export const FLOOR_GAP = 12;
export const LIFT_WIDTH = 80;
export const LIFT_GAP = 8;

/** The status sign hangs across the top of the scene, above the top floor. */
export const SIGN_HEIGHT = 64;
export const SIGN_GAP = 12;
/** The sign lists active tickets in a grid right of its title, filling each column top to bottom. */
export const SIGN_TITLE_WIDTH = 150;
export const SIGN_COLUMNS = 4;
export const SIGN_ROWS = 3;

export const DOOR_WIDTH = 26;
export const DOOR_HEIGHT = 46;
export const DOOR_INSET = 8;

/** Rooms per floor, left to right. */
export const FLOOR_LANES: Record<Floor, readonly LaneId[]> = {
  0: ["inbox", "ready", "in-progress", "in-review"],
  1: ["testing", "deploying", "done", "needs-human"],
};

const ROOMS_PER_FLOOR = 4;
const FLOOR_HEIGHT = ROOM_HEIGHT + WALKWAY_HEIGHT + SLAB_HEIGHT;
const ROOMS_RIGHT = SCENE_PADDING + ROOMS_PER_FLOOR * ROOM_WIDTH;
const LIFT_X = ROOMS_RIGHT + LIFT_GAP;

export const SCENE_WIDTH = LIFT_X + LIFT_WIDTH + SCENE_PADDING;
export const SCENE_HEIGHT = SCENE_PADDING + SIGN_HEIGHT + SIGN_GAP + 2 * FLOOR_HEIGHT + FLOOR_GAP + SCENE_PADDING;

/** The status sign, as wide as a floor of rooms. */
export const SIGN: Rect = {
  x: SCENE_PADDING,
  y: SCENE_PADDING,
  width: ROOMS_PER_FLOOR * ROOM_WIDTH,
  height: SIGN_HEIGHT,
};

/** Where entry number `index` on the sign starts: its left edge and text baseline. */
export function signEntrySlot(index: number): { x: number; y: number } {
  const column = Math.floor(index / SIGN_ROWS);
  const row = index % SIGN_ROWS;
  const columnWidth = (SIGN.width - SIGN_TITLE_WIDTH) / SIGN_COLUMNS;
  return { x: SIGN.x + SIGN_TITLE_WIDTH + column * columnWidth, y: SIGN.y + 20 + row * 17 };
}

function floorTop(floor: Floor): number {
  return SCENE_PADDING + SIGN_HEIGHT + SIGN_GAP + floor * (FLOOR_HEIGHT + FLOOR_GAP);
}

function buildRoom(lane: LaneId, floor: Floor, column: number): RoomLayout {
  const x = SCENE_PADDING + column * ROOM_WIDTH;
  const y = floorTop(floor);
  const bottom = y + ROOM_HEIGHT;
  const doorX = x + WALL + DOOR_INSET;
  return {
    lane,
    floor,
    column,
    x,
    y,
    width: ROOM_WIDTH,
    height: ROOM_HEIGHT,
    door: {
      x: doorX,
      y: bottom - DOOR_HEIGHT,
      width: DOOR_WIDTH,
      height: DOOR_HEIGHT,
      walkwayPoint: { x: doorX + DOOR_WIDTH / 2, y: bottom + WALKWAY_HEIGHT },
    },
  };
}

/** All 8 rooms: top floor first, each floor left to right. */
export const ROOMS: readonly RoomLayout[] = ([0, 1] as const).flatMap((floor) =>
  FLOOR_LANES[floor].map((lane, column) => buildRoom(lane, floor, column)),
);

export const ROOM_BY_LANE: Readonly<Record<LaneId, RoomLayout>> = Object.fromEntries(
  ROOMS.map((room) => [room.lane, room]),
) as Record<LaneId, RoomLayout>;

/** One walkway per floor, under that floor's rooms, running up to the lift. */
export const WALKWAYS: readonly WalkwayLayout[] = ([0, 1] as const).map((floor) => {
  const y = floorTop(floor) + ROOM_HEIGHT;
  return {
    floor,
    x: SCENE_PADDING,
    y,
    width: LIFT_X - SCENE_PADDING,
    height: WALKWAY_HEIGHT,
    floorY: y + WALKWAY_HEIGHT,
  };
});

const LIFT_TOP = floorTop(0);
const LIFT_BOTTOM = WALKWAYS[1].floorY;
const LIFT_CAR_HEIGHT = WALKWAY_HEIGHT + 30;

/** The lift at the right-hand end, connecting the two walkways. */
export const LIFT: LiftLayout = {
  x: LIFT_X,
  y: LIFT_TOP,
  width: LIFT_WIDTH,
  height: LIFT_BOTTOM - LIFT_TOP,
  car: {
    x: LIFT_X + 6,
    y: WALKWAYS[0].floorY - LIFT_CAR_HEIGHT,
    width: LIFT_WIDTH - 12,
    height: LIFT_CAR_HEIGHT,
  },
  stops: {
    0: { x: LIFT_X + LIFT_WIDTH / 2, y: WALKWAYS[0].floorY },
    1: { x: LIFT_X + LIFT_WIDTH / 2, y: WALKWAYS[1].floorY },
  },
};

/** Most workers drawn in one room; the rest are shown as a "+N" sign. */
export const MAX_WORKERS_PER_ROOM = 12;
export const WORKER_COLUMNS = 6;
export const WORKER_CELL_WIDTH = 32;
export const WORKER_ROW_HEIGHT = 74;
/** Worker sprite size in scene units. */
export const WORKER_WIDTH = 24;
export const WORKER_HEIGHT = 36;

/** Left edge of the worker grid, relative to the room: just right of the door. */
export const WORKERS_LEFT = WALL + DOOR_INSET + DOOR_WIDTH + 4;

/**
 * Where worker number `index` (0-11) stands in a room: the top-left corner of its sprite.
 * Workers fill two rows of six, right of the door; the issue number goes under the sprite.
 */
export function workerSlot(room: RoomLayout, index: number): { x: number; y: number } {
  const column = index % WORKER_COLUMNS;
  const row = Math.floor(index / WORKER_COLUMNS);
  return {
    x: room.x + WORKERS_LEFT + column * WORKER_CELL_WIDTH + (WORKER_CELL_WIDTH - WORKER_WIDTH) / 2,
    y: room.y + ROOM_HEADER_HEIGHT + 8 + row * WORKER_ROW_HEIGHT,
  };
}
