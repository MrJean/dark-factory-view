"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { helmetColours } from "@/lib/factory/helmets";
import { LANES } from "@/lib/factory/lanes";
import {
  roomContents,
  sceneMood,
  signContents,
  type RoomAnimation,
  type RoomContents,
  type SceneMood,
  type SignContents,
} from "@/lib/factory/scene";
import {
  LIFT,
  ROOM_BY_LANE,
  ROOM_HEADER_HEIGHT,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  SIGN,
  SIGN_COLUMNS,
  SIGN_ROWS,
  WALKWAYS,
  WALL,
  WORKER_CELL_WIDTH,
  WORKER_COLUMNS,
  WORKER_HEIGHT,
  WORKER_WIDTH,
  WORKERS_LEFT,
  signEntrySlot,
  workerSlot,
} from "@/lib/factory/scene-layout";
import { timeAgo } from "@/lib/factory/time";
import type { Ticket } from "@/lib/factory/types";
import { FADE_MS, walkDone, walkPosition, type Leaving, type Point, type Walk } from "@/lib/factory/walk";
import { useWorkerMotion } from "./useWorkerMotion";

/**
 * Worker sprite, 8 x 12 pixels, drawn in code. H = helmet (project colour), S = skin,
 * E = eyes, B = shirt, O = overalls, K = boots.
 */
const WORKER_SPRITE = [
  "..HHHH..",
  ".HHHHHH.",
  "HHHHHHHH",
  ".SSSSSS.",
  ".SESSES.",
  ".SSSSSS.",
  ".BOOOOB.",
  "BBOOOOBB",
  "S.OOOO.S",
  "..OOOO..",
  "..O..O..",
  ".KK..KK.",
];

/** The same worker with both arms in the air, for cheering in Done. */
const CHEER_SPRITE = [
  "S.HHHH.S",
  "SHHHHHHS",
  "HHHHHHHH",
  "BSSSSSSB",
  "BSESSESB",
  "BSSSSSSB",
  "BBOOOOBB",
  "..OOOO..",
  "..OOOO..",
  "..OOOO..",
  "..O..O..",
  ".KK..KK.",
];

const PIXEL = WORKER_WIDTH / WORKER_SPRITE[0].length;

const SPRITE_COLOURS: Record<string, string> = {
  S: "#f1c29a",
  E: "#1b1b24",
  B: "#d9d9e0",
  O: "#3d5a80",
  K: "#2b2b33",
};

/** The inspector in In review: white helmet and a pale lab coat. */
const INSPECTOR_COLOURS: Record<string, string> = { ...SPRITE_COLOURS, H: "#f4f4f8", B: "#c8ccd6", O: "#c8ccd6" };

/**
 * Pixel-art colours. The colours the scene shares with the rest of the page (sky, rooms, text,
 * the sign and Needs human) are theme values from app/globals.css, used as `fill-*` classes.
 */
const COLOURS = {
  wall: "#5b5f73",
  wallDark: "#3c3f4f",
  door: "#8a5a35",
  doorFrame: "#5c3a20",
  walkway: "#6f6a5c",
  walkwayEdge: "#a39d88",
  slab: "#4a4a55",
  liftShaft: "#262836",
  liftCable: "#8d90a3",
  liftCar: "#c9a43a",
  hazardDark: "#1b1b24",
  brick: "#b5562f",
  flag: "#e02424",
  pole: "#d9d9e0",
  hurdle: "#f08a2c",
  // Dark enough for the white EXIT text to reach 4.5:1.
  exit: "#1b7a34",
  lens: "#9fd8f5",
  rocketBody: "#e8e8ee",
  rocketTrim: "#e8553e",
  rocketWindow: "#3fa7f0",
  flameOuter: "#f08a2c",
  flameInner: "#f2c230",
  paper: "#f4f4f8",
  paperLine: "#7a86ff",
  snore: "#9fd8f5",
  night: "#05060c",
  beaconBase: "#3c3f4f",
  beacon: "#ff3b3b",
  beaconGlow: "#ff8080",
  /** Helmet for a project without a colour; never expected, as every project gets one. */
  fallbackHelmet: "#f4f4f8",
};

/** How much of its brightness the artwork keeps while the factory is idle. */
const IDLE_BRIGHTNESS = 0.5;

/**
 * The idle "lights down" filter (a `url(#…)`), or undefined while the factory works. It goes on
 * the artwork only: room names, counts and issue numbers stay at full contrast.
 */
const DimContext = createContext<string | undefined>(undefined);

/** Artwork that is dimmed while the factory is idle. Never put text that must stay readable in here. */
function Art({ children }: { children: ReactNode }) {
  const filter = useContext(DimContext);
  return (
    <g filter={filter} data-art>
      {children}
    </g>
  );
}

/** CSS classes for the looping animations; the keyframes live in app/globals.css. */
const BODY_ANIMATION: Record<RoomAnimation, string | null> = {
  "look-around": null,
  queue: "anim-queue",
  build: null,
  inspect: "anim-present",
  "obstacle-course": "anim-jump",
  "board-rocket": "anim-board",
  cheer: "anim-cheer",
  "wave-flag": null,
};

function animated(className: string): string {
  return `scene-anim ${className}`;
}

function spritePixels(sprite: readonly string[], x: number, y: number, palette: Record<string, string>): ReactNode[] {
  const pixels: ReactNode[] = [];
  sprite.forEach((row, rowIndex) => {
    [...row].forEach((cell, columnIndex) => {
      if (cell === ".") return;
      pixels.push(
        <rect
          key={`${rowIndex}-${columnIndex}`}
          x={x + columnIndex * PIXEL}
          y={y + rowIndex * PIXEL}
          width={PIXEL}
          height={PIXEL}
          // Eyes are drawn separately so they can look around.
          fill={cell === "E" ? palette.S : palette[cell]}
        />,
      );
    });
  });
  return pixels;
}

function Eyes({
  x,
  y,
  className,
  style,
  closed = false,
}: {
  x: number;
  y: number;
  className?: string;
  style?: CSSProperties;
  closed?: boolean;
}) {
  if (closed) {
    // Shut eyes: a thin dark line low in each eye.
    return (
      <g data-eyes="closed">
        <rect x={x + 2 * PIXEL - 1} y={y + 5 * PIXEL - 1} width={PIXEL + 1} height={1} fill={SPRITE_COLOURS.E} />
        <rect x={x + 5 * PIXEL} y={y + 5 * PIXEL - 1} width={PIXEL + 1} height={1} fill={SPRITE_COLOURS.E} />
      </g>
    );
  }
  return (
    <g className={className} style={style} data-eyes>
      <rect x={x + 2 * PIXEL} y={y + 4 * PIXEL} width={PIXEL} height={PIXEL} fill={SPRITE_COLOURS.E} />
      <rect x={x + 5 * PIXEL} y={y + 4 * PIXEL} width={PIXEL} height={PIXEL} fill={SPRITE_COLOURS.E} />
    </g>
  );
}

/** Things a worker holds or uses, drawn relative to the sprite's top-left corner. */
function Hammer({ x, y, style, still }: { x: number; y: number; style: CSSProperties; still: boolean }) {
  // Held in the right hand; swings down onto the bricks.
  return (
    <g className={still ? undefined : animated("anim-hammer")} style={still ? undefined : style} data-prop="hammer">
      <rect x={x + 22} y={y + 16} width={2} height={10} fill={COLOURS.doorFrame} />
      <rect x={x + 20} y={y + 13} width={8} height={4} fill={COLOURS.liftCable} />
    </g>
  );
}

function Bricks({ x, y }: { x: number; y: number }) {
  return (
    <g data-prop="bricks">
      <rect x={x + 22} y={y + 28} width={8} height={3} fill={COLOURS.brick} />
      <rect x={x + 21} y={y + 32} width={4} height={4} fill={COLOURS.brick} />
      <rect x={x + 26} y={y + 32} width={4} height={4} fill={COLOURS.brick} />
    </g>
  );
}

function Clipboard({ x, y }: { x: number; y: number }) {
  return (
    <g data-prop="work">
      <rect x={x + 7} y={y + 21} width={10} height={9} fill={COLOURS.paper} />
      <rect x={x + 9} y={y + 23} width={6} height={1} fill={COLOURS.paperLine} />
      <rect x={x + 9} y={y + 26} width={6} height={1} fill={COLOURS.paperLine} />
    </g>
  );
}

function Hurdle({ x, y, style, still }: { x: number; y: number; style: CSSProperties; still: boolean }) {
  // Slides under the worker's feet, right to left, like a course rolling past.
  return (
    <g className={still ? undefined : animated("anim-hurdle")} style={still ? undefined : style} data-prop="hurdle">
      <rect x={x + 22} y={y + 29} width={8} height={2} fill={COLOURS.hurdle} />
      <rect x={x + 22} y={y + 29} width={2} height={7} fill={COLOURS.pole} />
      <rect x={x + 28} y={y + 29} width={2} height={7} fill={COLOURS.pole} />
    </g>
  );
}

function RedFlag({ x, y, style }: { x: number; y: number; style: CSSProperties }) {
  return (
    <g className={animated("anim-wave")} style={style} data-prop="red-flag">
      <rect x={x + 22} y={y - 6} width={2} height={33} fill={COLOURS.pole} />
      <rect x={x + 24} y={y - 6} width={9} height={7} fill={COLOURS.flag} />
    </g>
  );
}

/** "z Z" over a sleeping head. */
function Snore({ x, y }: { x: number; y: number }) {
  return (
    <g className={animated("anim-snore")} fill={COLOURS.snore} fontWeight="bold" data-snore aria-hidden="true">
      <text x={x + WORKER_WIDTH - 2} y={y + 2} fontSize={8}>
        z
      </text>
      <text x={x + WORKER_WIDTH + 4} y={y - 5} fontSize={11}>
        Z
      </text>
    </g>
  );
}

/** Makes a worker a button that opens its ticket details. */
interface WorkerSelect {
  selected: boolean;
  panelId: string;
  onSelect: (ticket: Ticket, element: Element) => void;
}

function Worker({
  ticket,
  colour,
  x,
  y,
  index,
  animation,
  asleep = false,
  select,
}: {
  ticket: Ticket;
  colour: string;
  x: number;
  y: number;
  /** Position in the room; left out while walking. */
  index?: number;
  animation: RoomAnimation | "walk" | "still";
  /** No update for a long time: eyes shut, nothing moves, "z Z" over the head. */
  asleep?: boolean;
  /** When given, the worker is a button that opens its ticket details. */
  select?: WorkerSelect;
}) {
  // Stagger the loops so a room does not move in lockstep.
  const step = index ?? 0;
  const delay: CSSProperties = { animationDelay: `${-((step % WORKER_COLUMNS) * 0.4 + Math.floor(step / WORKER_COLUMNS) * 0.2)}s` };
  const bodyAnimation =
    animation === "walk" ? "anim-walk" : animation === "still" || asleep ? null : BODY_ANIMATION[animation];
  const palette = { ...SPRITE_COLOURS, H: colour };
  const sprite = animation === "cheer" ? CHEER_SPRITE : WORKER_SPRITE;
  const name = `${ticket.project} #${ticket.number}: ${ticket.title}${asleep ? " (asleep)" : ""}`;
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (!select || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    select.onSelect(ticket, event.currentTarget);
  };

  return (
    <g
      data-worker={ticket.id}
      data-project={ticket.project}
      data-helmet={colour}
      data-position={index === undefined ? undefined : index + 1}
      data-priority={ticket.priority}
      data-asleep={asleep ? "true" : undefined}
      data-selected={select?.selected ? "true" : undefined}
      className={select ? "scene-worker" : undefined}
      role={select ? "button" : undefined}
      tabIndex={select ? 0 : undefined}
      aria-label={select ? `${name}. Show details` : undefined}
      aria-expanded={select ? select.selected : undefined}
      aria-controls={select?.selected ? select.panelId : undefined}
      onClick={select ? (event) => select.onSelect(ticket, event.currentTarget) : undefined}
      onKeyDown={select ? onKeyDown : undefined}
    >
      <title>{name}</title>
      {select && (
        // Hit area, and the ring shown when the worker has keyboard focus or is selected.
        <rect
          x={x - 4}
          y={y - 4}
          width={WORKER_WIDTH + 8}
          height={WORKER_HEIGHT + 22}
          fill="transparent"
          className="worker-ring stroke-accent"
          strokeWidth={2}
        />
      )}
      <Art>
        {animation === "build" && <Bricks x={x} y={y} />}
        {animation === "obstacle-course" && <Hurdle x={x} y={y} style={delay} still={asleep} />}
        <g className={bodyAnimation ? animated(bodyAnimation) : undefined} style={bodyAnimation ? delay : undefined} data-body>
          {spritePixels(sprite, x, y, palette)}
          <Eyes
            x={x}
            y={y}
            className={animation === "look-around" && !asleep ? animated("anim-look") : undefined}
            style={animation === "look-around" && !asleep ? delay : undefined}
            closed={asleep}
          />
          {animation === "inspect" && <Clipboard x={x} y={y} />}
        </g>
        {animation === "build" && <Hammer x={x} y={y} style={delay} still={asleep} />}
        {asleep && <Snore x={x} y={y} />}
        {animation === "wave-flag" && <RedFlag x={x} y={y} style={delay} />}
      </Art>
      {/* The issue number never moves and is never dimmed, so it stays readable whatever the worker does. */}
      <text
        x={x + WORKER_WIDTH / 2}
        y={y + WORKER_HEIGHT + 13}
        textAnchor="middle"
        fontSize={10}
        className="fill-ink"
        data-worker-label
      >
        #{ticket.number}
      </text>
    </g>
  );
}

/** The inspector in In review, sweeping a magnifying glass over the work to its left. */
function Inspector({ x, y, asleep }: { x: number; y: number; asleep: boolean }) {
  return (
    <g data-station="inspector" data-asleep={asleep ? "true" : undefined}>
      <title>{asleep ? "Inspector (asleep)" : "Inspector"}</title>
      {spritePixels(WORKER_SPRITE, x, y, INSPECTOR_COLOURS)}
      <Eyes x={x - PIXEL} y={y} closed={asleep} />
      {asleep && <Snore x={x} y={y} />}
      <g className={asleep ? undefined : animated("anim-magnify")} data-prop="magnifier">
        <rect x={x - 5} y={y + 24} width={6} height={2} fill={COLOURS.doorFrame} />
        <rect x={x - 14} y={y + 16} width={10} height={10} fill={COLOURS.liftCable} />
        <rect x={x - 12} y={y + 18} width={6} height={6} fill={COLOURS.lens} />
      </g>
    </g>
  );
}

/** The rocket in Deploying, with a flickering flame. */
function Rocket({ x, y, asleep }: { x: number; y: number; asleep: boolean }) {
  return (
    <g data-station="rocket" data-asleep={asleep ? "true" : undefined}>
      <title>{asleep ? "Rocket (engine off)" : "Rocket"}</title>
      <rect x={x + 10} y={y - 4} width={4} height={4} fill={COLOURS.rocketTrim} />
      <rect x={x + 8} y={y} width={8} height={4} fill={COLOURS.rocketTrim} />
      <rect x={x + 6} y={y + 4} width={12} height={28} fill={COLOURS.rocketBody} />
      <rect x={x + 9} y={y + 10} width={6} height={6} fill={COLOURS.rocketWindow} />
      <rect x={x + 2} y={y + 22} width={4} height={12} fill={COLOURS.rocketTrim} />
      <rect x={x + 18} y={y + 22} width={4} height={12} fill={COLOURS.rocketTrim} />
      <rect x={x + 8} y={y + 32} width={8} height={4} fill={COLOURS.liftShaft} />
      {/* The engine is off while the factory sleeps. */}
      {!asleep && (
        <g className={animated("anim-flame")} data-prop="flame">
          <rect x={x + 8} y={y + 36} width={8} height={7} fill={COLOURS.flameOuter} />
          <rect x={x + 10} y={y + 36} width={4} height={4} fill={COLOURS.flameInner} />
        </g>
      )}
    </g>
  );
}

/** Fixed props that set each room's scene. */
function RoomProps({ contents }: { contents: RoomContents }) {
  const { room, animation } = contents;
  const gridLeft = room.x + WORKERS_LEFT;
  const gridWidth = WORKER_COLUMNS * WORKER_CELL_WIDTH;
  switch (animation) {
    case "look-around": {
      // The entrance hatch in the ceiling, with hazard stripes.
      const top = room.y + ROOM_HEADER_HEIGHT;
      const stripes = Math.floor(gridWidth / 8);
      return (
        <g data-prop="hatch">
          <rect x={gridLeft} y={top} width={gridWidth} height={6} fill={COLOURS.hazardDark} />
          {Array.from({ length: stripes }, (_, i) =>
            i % 2 === 0 ? <rect key={i} x={gridLeft + i * 8} y={top} width={8} height={4} className="fill-accent" /> : null,
          )}
        </g>
      );
    }
    case "queue": {
      // The gate at the head of the queue, just left of the first worker.
      const head = workerSlot(room, 0);
      const gateX = head.x - 6;
      return (
        <g data-prop="gate">
          <rect x={gateX} y={head.y - 4} width={4} height={WORKER_HEIGHT + 4} fill={COLOURS.pole} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={gateX} y={head.y + i * 10} width={4} height={5} fill={COLOURS.flag} />
          ))}
        </g>
      );
    }
    case "cheer": {
      // The EXIT text is drawn by Room, outside the dimmed artwork.
      const { door } = room;
      return (
        <g data-prop="exit">
          <rect x={door.x - 2} y={door.y - 16} width={door.width + 4} height={12} fill={COLOURS.exit} />
        </g>
      );
    }
    default:
      return null;
  }
}

function Room({
  contents,
  colours,
  walking,
  mood,
  selectFor,
}: {
  contents: RoomContents;
  colours: Map<string, string>;
  /** Workers still on their way to this room: their slot stays empty until they arrive. */
  walking: ReadonlySet<string>;
  mood: SceneMood;
  selectFor: (ticket: Ticket) => WorkerSelect;
}) {
  const { lane, room, count, workers, overflow, animation, station } = contents;
  const { door } = room;
  const right = room.x + room.width;
  const stationSlot = workerSlot(room, workers.length);
  const needsHuman = lane.id === "needs-human";
  // Needs human turns red when it has tickets, so it stands out like the red lane in the list view.
  const alarm = needsHuman && count > 0;
  return (
    <g data-lane={lane.id} data-count={count} data-animation={animation} data-alarm={alarm ? "true" : undefined}>
      <Art>
        <rect
          x={room.x}
          y={room.y}
          width={room.width}
          height={room.height}
          fill={alarm ? undefined : COLOURS.wall}
          className={alarm ? "fill-alarm" : undefined}
        />
        <rect
          x={room.x + WALL}
          y={room.y + WALL}
          width={room.width - 2 * WALL}
          height={room.height - WALL}
          className={needsHuman ? "fill-alarm-soft" : "fill-room"}
        />
        <rect
          x={room.x + WALL}
          y={room.y + WALL}
          width={room.width - 2 * WALL}
          height={ROOM_HEADER_HEIGHT - WALL}
          className={alarm ? "fill-alarm" : "fill-raised"}
          data-room-header
        />

        {/* Door onto the walkway */}
        <rect x={door.x - 3} y={door.y - 3} width={door.width + 6} height={door.height + 3} fill={COLOURS.doorFrame} />
        <rect x={door.x} y={door.y} width={door.width} height={door.height} fill={COLOURS.door} />
        <rect x={door.x + door.width - 8} y={door.y + door.height / 2} width={4} height={4} className="fill-accent" />

        <RoomProps contents={contents} />
        {station && animation === "inspect" && <Inspector x={stationSlot.x} y={stationSlot.y} asleep={mood.idle} />}
        {station && animation === "board-rocket" && <Rocket x={stationSlot.x} y={stationSlot.y} asleep={mood.idle} />}
      </Art>

      {/* Labels are never dimmed, so they stay readable while the factory is idle. */}
      <text x={room.x + WALL + 8} y={room.y + 26} fontSize={15} fontWeight="bold" className="fill-ink">
        {lane.title}
      </text>
      <text
        x={right - WALL - 8}
        y={room.y + 26}
        fontSize={15}
        fontWeight="bold"
        textAnchor="end"
        className="fill-ink"
        data-room-count
      >
        {count}
      </text>
      {overflow > 0 && (
        <g data-overflow={overflow}>
          <rect x={right - WALL - 82} y={room.y + 11} width={40} height={20} className="fill-accent" />
          <text
            x={right - WALL - 62}
            y={room.y + 26}
            fontSize={14}
            fontWeight="bold"
            textAnchor="middle"
            className="fill-accent-ink"
          >
            +{overflow}
          </text>
        </g>
      )}
      {animation === "cheer" && (
        <text
          x={door.x + door.width / 2}
          y={door.y - 7}
          fontSize={9}
          fontWeight="bold"
          textAnchor="middle"
          className="fill-ink"
        >
          EXIT
        </text>
      )}

      {workers.map((ticket, index) => {
        if (walking.has(ticket.id)) return null;
        const slot = workerSlot(room, index);
        return (
          <Worker
            key={ticket.id}
            ticket={ticket}
            colour={colours.get(ticket.project) ?? COLOURS.fallbackHelmet}
            x={slot.x}
            y={slot.y}
            index={index}
            animation={animation}
            asleep={mood.stale.has(ticket.id)}
            select={selectFor(ticket)}
          />
        );
      })}
    </g>
  );
}

/** Space kept clear at the top of the lift shaft for the "LIFT" label. */
const LIFT_LABEL_CLEARANCE = 20;

/** A worker's position is its feet; the sprite is drawn from its top-left corner. */
function spriteCorner(point: Point): { x: number; y: number } {
  return { x: point.x - WORKER_WIDTH / 2, y: point.y - WORKER_HEIGHT };
}

/** A worker on its way to another room. */
function Walker({
  ticket,
  walk,
  now,
  colour,
  dropClip,
  select,
}: {
  ticket: Ticket;
  walk: Walk;
  now: number;
  colour: string;
  dropClip: string;
  select: WorkerSelect;
}) {
  const position = walkPosition(walk, now);
  const corner = spriteCorner(position.point);
  return (
    <g
      data-walker={ticket.id}
      data-walk-to={walk.lane}
      data-place={position.place.kind}
      clipPath={walk.kind === "drop" ? `url(#${dropClip})` : undefined}
    >
      <Worker
        ticket={ticket}
        colour={colour}
        x={corner.x}
        y={corner.y}
        animation={walk.kind === "drop" ? "still" : "walk"}
        select={select}
      />
    </g>
  );
}

/** A worker whose ticket left the data, fading out where it stood. */
function Fading({ item, colour }: { item: Leaving; colour: string }) {
  const corner = spriteCorner(item.point);
  return (
    <g className="scene-fade" style={{ animationDuration: `${FADE_MS}ms` }} data-leaving={item.ticket.id}>
      <Worker ticket={item.ticket} colour={colour} x={corner.x} y={corner.y} animation="still" />
    </g>
  );
}

function Building({ liftCarY }: { liftCarY?: number }) {
  const cableX = LIFT.x + LIFT.width / 2;
  // The car rides with a worker in the lift; otherwise it rests at the top floor.
  const car = { ...LIFT.car, y: liftCarY ?? LIFT.car.y };
  return (
    <g aria-hidden="true">
      <Art>
        {WALKWAYS.map((walkway) => (
          <g key={walkway.floor} data-walkway={walkway.floor}>
            <rect x={walkway.x} y={walkway.y} width={walkway.width} height={walkway.height} fill={COLOURS.wallDark} />
            <rect x={walkway.x} y={walkway.floorY - 8} width={walkway.width} height={8} fill={COLOURS.walkway} />
            <rect x={walkway.x} y={walkway.floorY - 8} width={walkway.width} height={2} fill={COLOURS.walkwayEdge} />
            <rect x={walkway.x} y={walkway.floorY} width={walkway.width + LIFT.width} height={12} fill={COLOURS.slab} />
          </g>
        ))}
      </Art>
      <g data-lift>
        <Art>
          <rect x={LIFT.x} y={LIFT.y} width={LIFT.width} height={LIFT.height} fill={COLOURS.liftShaft} />
          <rect x={LIFT.x} y={LIFT.y} width={4} height={LIFT.height} fill={COLOURS.wall} />
          <rect x={LIFT.x + LIFT.width - 4} y={LIFT.y} width={4} height={LIFT.height} fill={COLOURS.wall} />
          {/* The cable starts below the "LIFT" label so it does not cross the text. */}
          <rect
            x={cableX - 1}
            y={LIFT.y + LIFT_LABEL_CLEARANCE}
            width={2}
            height={car.y - LIFT.y - LIFT_LABEL_CLEARANCE}
            fill={COLOURS.liftCable}
            data-lift-cable
          />
          <rect x={car.x} y={car.y} width={car.width} height={car.height} fill={COLOURS.liftCar} data-lift-car />
          <rect
            x={car.x + 6}
            y={car.y + 6}
            width={car.width - 12}
            height={car.height - 12}
            fill={COLOURS.liftShaft}
          />
        </Art>
        <text x={cableX} y={LIFT.y + 14} fontSize={11} fontWeight="bold" textAnchor="middle" className="fill-ink">
          LIFT
        </text>
      </g>
    </g>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The status sign across the top of the scene: "Working on" with the active tickets, or "Idle". */
function StatusSign({ sign, colours }: { sign: SignContents; colours: Map<string, string> }) {
  const lastSlot = signEntrySlot(SIGN_COLUMNS * SIGN_ROWS - 1);
  return (
    <g data-sign data-status={sign.status}>
      <rect x={SIGN.x} y={SIGN.y} width={SIGN.width} height={SIGN.height} className="fill-accent" />
      <rect x={SIGN.x + 4} y={SIGN.y + 4} width={SIGN.width - 8} height={SIGN.height - 8} className="fill-canvas" />
      <text x={SIGN.x + 16} y={SIGN.y + 32} fontSize={18} fontWeight="bold" className="fill-accent" data-sign-status>
        {sign.status}
      </text>
      {sign.status === "Idle" && (
        <text x={SIGN.x + 16} y={SIGN.y + 50} fontSize={12} className="fill-ink">
          {plural(sign.waiting, "ticket waiting", "tickets waiting")}
        </text>
      )}
      {sign.tickets.map((ticket, index) => {
        const slot = signEntrySlot(index);
        return (
          <g key={ticket.id} data-sign-ticket={ticket.id}>
            <title>{`${ticket.project} #${ticket.number}: ${ticket.title}`}</title>
            <rect
              x={slot.x}
              y={slot.y - 9}
              width={9}
              height={9}
              fill={colours.get(ticket.project) ?? COLOURS.fallbackHelmet}
            />
            <text x={slot.x + 14} y={slot.y} fontSize={11} className="fill-ink">
              {`${ticket.project} #${ticket.number}`}
            </text>
          </g>
        );
      })}
      {sign.overflow > 0 && (
        <text x={lastSlot.x + 14} y={lastSlot.y} fontSize={11} fontWeight="bold" className="fill-accent" data-sign-overflow>
          +{sign.overflow} more
        </text>
      )}
    </g>
  );
}

/** A red rotating beacon on top of the lift, lit while any ticket needs a human. */
function WarningLight({ count }: { count: number }) {
  const x = LIFT.x + LIFT.width / 2;
  const baseY = LIFT.y - 24;
  return (
    <g data-warning-light="on">
      <title>{`Warning: ${plural(count, "ticket needs", "tickets need")} a human`}</title>
      <rect x={x - 3} y={baseY + 12} width={6} height={LIFT.y - baseY - 12} fill={COLOURS.beaconBase} />
      <rect x={x - 16} y={baseY} width={32} height={12} fill={COLOURS.beaconBase} />
      <rect x={x - 12} y={baseY - 22} width={24} height={22} fill={COLOURS.beacon} />
      <rect x={x - 8} y={baseY - 18} width={6} height={8} fill={COLOURS.beaconGlow} />
      {/* The glow flashes; with reduced motion it stays on. */}
      <g className={animated("anim-beacon")} fill={COLOURS.beaconGlow} data-beacon-glow>
        <rect x={x - 30} y={baseY - 14} width={12} height={4} />
        <rect x={x + 18} y={baseY - 14} width={12} height={4} />
        <rect x={x - 26} y={baseY - 30} width={8} height={4} />
        <rect x={x + 18} y={baseY - 30} width={8} height={4} />
      </g>
    </g>
  );
}

function sceneLabel(sign: SignContents, tickets: readonly Ticket[], mood: SceneMood): string {
  const parts: string[] = [];
  if (sign.status === "Idle") {
    parts.push(`Idle, ${plural(sign.waiting, "ticket waiting", "tickets waiting")}. The lights are dimmed.`);
  } else {
    const listed = sign.tickets.map((ticket) => `${ticket.project} #${ticket.number}`);
    if (sign.overflow > 0) listed.push(`${sign.overflow} more`);
    parts.push(`Working on ${listed.join(", ")}.`);
  }
  if (mood.warning) {
    const count = tickets.filter((ticket) => ticket.lane === "needs-human").length;
    parts.push(`Warning light on: ${plural(count, "ticket needs", "tickets need")} a human.`);
  }
  const asleep = tickets.filter((ticket) => mood.stale.has(ticket.id));
  if (asleep.length > 0) {
    parts.push(`Asleep, no update for an hour or more: ${asleep.map((t) => `${t.project} #${t.number}`).join(", ")}.`);
  }
  return `Factory scene. ${parts.join(" ")}`;
}

const LANE_TITLE = new Map(LANES.map((lane) => [lane.id, lane.title]));

/** The details of the selected worker's ticket, with a link to its GitHub issue. */
function WorkerPanel({
  ticket,
  now,
  asleep,
  id,
  onClose,
}: {
  ticket: Ticket;
  now: number;
  asleep: boolean;
  id: string;
  onClose: () => void;
}) {
  const headingId = `${id}-heading`;
  const ref = useRef<HTMLDivElement>(null);
  // Move focus into the panel when it opens (or shows another ticket), which also scrolls it into view.
  useEffect(() => {
    ref.current?.focus();
  }, [ticket.id]);

  return (
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={headingId}
      tabIndex={-1}
      // Under the scene on phones, over its top-right corner on wider screens.
      className="mt-3 rounded-lg border-2 border-accent bg-raised px-4 pt-3 pb-4 text-sm text-ink shadow-xl shadow-black/50 focus:outline-2 focus:outline-offset-2 focus:outline-focus sm:absolute sm:top-2 sm:right-2 sm:mt-0 sm:w-80 sm:max-w-[calc(100%-1rem)]"
      data-worker-panel={ticket.id}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id={headingId} className="text-base font-bold wrap-anywhere">
          {ticket.title}
        </h2>
        <button
          type="button"
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md border-2 border-edge text-xl leading-none text-ink hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          onClick={onClose}
          aria-label="Close ticket details"
        >
          ×
        </button>
      </div>
      <dl className="my-3 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 [&_dd]:wrap-anywhere [&_dt]:text-muted">
        <dt>Project</dt>
        <dd data-field="project">
          {ticket.project} #{ticket.number}
        </dd>
        <dt>Priority</dt>
        <dd data-field="priority">{ticket.priority}</dd>
        <dt>Lane</dt>
        <dd data-field="lane">{LANE_TITLE.get(ticket.lane) ?? ticket.lane}</dd>
        <dt>Last update</dt>
        <dd data-field="updated">
          {timeAgo(ticket.updatedAt, now)}
          {asleep ? " (asleep)" : ""}
        </dd>
      </dl>
      <a
        href={ticket.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block rounded-md bg-accent px-3 py-2 font-bold text-accent-ink underline hover:bg-accent/85"
      >
        Open on GitHub
      </a>
    </div>
  );
}

// The colour chips use inline styles: their colour is per project, and they stay visible without utility CSS.
function swatchStyle(colour: string): CSSProperties {
  return {
    display: "inline-block",
    flexShrink: 0,
    boxSizing: "border-box",
    width: 16,
    height: 16,
    backgroundColor: colour,
    border: "2px solid currentColor",
  };
}

export function HelmetLegend({ colours }: { colours: Map<string, string> }) {
  if (colours.size === 0) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
      <span id="legend-heading" className="font-semibold text-muted">
        Helmet colours
      </span>
      <ul aria-labelledby="legend-heading" className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5" data-legend>
        {[...colours].map(([project, colour]) => (
          <li
            key={project}
            className="flex min-w-0 items-center gap-2 wrap-anywhere text-ink"
            data-project={project}
            data-helmet={colour}
          >
            <span aria-hidden="true" data-swatch style={swatchStyle(colour)} />
            {project}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Side view of the factory: a status sign over two floors of rooms, one room per lane and one
 * worker per ticket. Workers in each room loop their own animation. When a ticket changes lane its
 * worker walks to the new room; room counts always follow the data, not the walking workers.
 */
export function FactoryScene({ tickets, now: wallClock }: { tickets: readonly Ticket[]; now?: number }) {
  const { motion, now } = useWorkerMotion(tickets);
  const dropClip = useId();
  const panelId = useId();
  const dimId = useId();
  // Wall-clock time for "last update" and sleeping workers; the page passes it in and keeps it ticking.
  const [mountedAt] = useState(Date.now);
  const at = wallClock ?? mountedAt;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const opener = useRef<Element | null>(null);
  const sceneRef = useRef<SVGSVGElement>(null);
  const rooms = roomContents(tickets);
  const sign = signContents(tickets);
  const mood = sceneMood(tickets, at);
  const selected = tickets.find((ticket) => ticket.id === selectedId) ?? null;
  const colours = helmetColours(tickets.map((ticket) => ticket.project));
  const byId = new Map(tickets.map((ticket) => [ticket.id, ticket]));
  const walkers = [...motion.walks]
    .filter(([id, walk]) => byId.has(id) && !walkDone(walk, now))
    .map(([id, walk]) => ({ ticket: byId.get(id) as Ticket, walk }));
  const walking = new Set(walkers.map(({ ticket }) => ticket.id));
  const riding = walkers.map(({ walk }) => walkPosition(walk, now)).find((position) => position.place.kind === "lift");
  const inbox = ROOM_BY_LANE.inbox;
  const colourOf = (ticket: Ticket) => colours.get(ticket.project) ?? COLOURS.fallbackHelmet;
  const description = rooms
    .map(({ lane, count }) => `${lane.title}: ${count} ${count === 1 ? "ticket" : "tickets"}`)
    .join(", ");

  const selectFor = (ticket: Ticket): WorkerSelect => ({
    selected: ticket.id === selected?.id,
    panelId,
    onSelect: (picked, element) => {
      opener.current = element;
      setSelectedId(picked.id);
    },
  });

  const closePanel = () => {
    const id = selectedId;
    setSelectedId(null);
    // Give focus back to the worker that opened the panel (it may have walked to another room).
    const worker = [...(sceneRef.current?.querySelectorAll<SVGGElement>('[data-worker][role="button"]') ?? [])].find(
      (element) => element.getAttribute("data-worker") === id,
    );
    const target = worker ?? (opener.current?.isConnected ? opener.current : null);
    if (target instanceof SVGElement || target instanceof HTMLElement) target.focus();
  };
  const closeRef = useRef(closePanel);
  useEffect(() => {
    closeRef.current = closePanel;
  });

  const open = selected !== null;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <figure
      className="m-0 flex max-w-full min-w-0 flex-col gap-2"
      data-scene
      data-idle={mood.idle ? "true" : "false"}
      data-warning={mood.warning ? "true" : "false"}
    >
      {/* The legend and the hint share one row directly above the scene. */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-sm" data-scene-toolbar>
        <HelmetLegend colours={colours} />
        <p className="m-0 text-muted" data-scene-hint>
          <span className="min-[928px]:hidden">Scroll the scene sideways to see every room. </span>
          Select a worker to see its ticket.
        </p>
      </div>
      <div className="relative max-w-full min-w-0" data-scene-frame>
      {/* The scene keeps a readable width and scrolls inside this box, so the page never scrolls sideways. */}
      <div
        className="max-w-full overflow-x-auto overscroll-x-contain rounded-lg border-2 border-edge bg-panel"
        data-scene-scroll
      >
        <svg
          ref={sceneRef}
          viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
          className="block h-auto w-full min-w-[880px] font-mono"
          shapeRendering="crispEdges"
          role="group"
          aria-label={sceneLabel(sign, tickets, mood)}
        >
          <rect width={SCENE_WIDTH} height={SCENE_HEIGHT} className="fill-panel" />
          {mood.idle && (
            // Lights down: the sky darkens and the artwork is dimmed (see Art); text stays bright.
            <rect
              x={0}
              y={SIGN.y + SIGN.height}
              width={SCENE_WIDTH}
              height={SCENE_HEIGHT - SIGN.y - SIGN.height}
              fill={COLOURS.night}
              opacity={1 - IDLE_BRIGHTNESS}
              pointerEvents="none"
              data-lights="dim"
            />
          )}
          <StatusSign sign={sign} colours={colours} />
          <defs>
            <filter id={dimId} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
              <feComponentTransfer>
                <feFuncR type="linear" slope={IDLE_BRIGHTNESS} />
                <feFuncG type="linear" slope={IDLE_BRIGHTNESS} />
                <feFuncB type="linear" slope={IDLE_BRIGHTNESS} />
              </feComponentTransfer>
            </filter>
            {/* New Inbox workers drop from the hatch, so they are hidden above it. */}
            <clipPath id={dropClip}>
              <rect
                x={inbox.x + WALL}
                y={inbox.y + ROOM_HEADER_HEIGHT}
                width={inbox.width - 2 * WALL}
                height={inbox.height - ROOM_HEADER_HEIGHT}
              />
            </clipPath>
          </defs>
          <DimContext.Provider value={mood.idle ? `url(#${dimId})` : undefined}>
            <Building liftCarY={riding ? riding.point.y - LIFT.car.height : undefined} />
            {mood.warning && <WarningLight count={tickets.filter((t) => t.lane === "needs-human").length} />}
            {rooms.map((contents) => (
              <Room
                key={contents.lane.id}
                contents={contents}
                colours={colours}
                walking={walking}
                mood={mood}
                selectFor={selectFor}
              />
            ))}
            {[...motion.leaving.values()].map((item) => (
              <Fading key={item.ticket.id} item={item} colour={colourOf(item.ticket)} />
            ))}
            {walkers.map(({ ticket, walk }) => (
              <Walker
                key={ticket.id}
                ticket={ticket}
                walk={walk}
                now={now}
                colour={colourOf(ticket)}
                dropClip={dropClip}
                select={selectFor(ticket)}
              />
            ))}
          </DimContext.Provider>
        </svg>
      </div>
      {selected && (
        <WorkerPanel
          ticket={selected}
          now={at}
          asleep={mood.stale.has(selected.id)}
          id={panelId}
          onClose={closePanel}
        />
      )}
      </div>
      <figcaption className="sr-only">{description}</figcaption>
    </figure>
  );
}
