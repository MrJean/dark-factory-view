"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { helmetColours } from "@/lib/factory/helmets";
import { roomContents, signContents, type RoomAnimation, type RoomContents, type SignContents } from "@/lib/factory/scene";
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

const COLOURS = {
  sky: "#1d1f2e",
  wall: "#5b5f73",
  wallDark: "#3c3f4f",
  room: "#2c2f40",
  roomNeedsHuman: "#40262c",
  header: "#24273a",
  text: "#f4f4f8",
  door: "#8a5a35",
  doorFrame: "#5c3a20",
  walkway: "#6f6a5c",
  walkwayEdge: "#a39d88",
  slab: "#4a4a55",
  liftShaft: "#262836",
  liftCable: "#8d90a3",
  liftCar: "#c9a43a",
  sign: "#f2c230",
  signText: "#1b1b24",
  signPanel: "#12141f",
  hazardDark: "#1b1b24",
  brick: "#b5562f",
  flag: "#e02424",
  pole: "#d9d9e0",
  hurdle: "#f08a2c",
  exit: "#1f8a3a",
  lens: "#9fd8f5",
  rocketBody: "#e8e8ee",
  rocketTrim: "#e8553e",
  rocketWindow: "#3fa7f0",
  flameOuter: "#f08a2c",
  flameInner: "#f2c230",
  paper: "#f4f4f8",
  paperLine: "#7a86ff",
};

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

function Eyes({ x, y, className, style }: { x: number; y: number; className?: string; style?: CSSProperties }) {
  return (
    <g className={className} style={style} data-eyes>
      <rect x={x + 2 * PIXEL} y={y + 4 * PIXEL} width={PIXEL} height={PIXEL} fill={SPRITE_COLOURS.E} />
      <rect x={x + 5 * PIXEL} y={y + 4 * PIXEL} width={PIXEL} height={PIXEL} fill={SPRITE_COLOURS.E} />
    </g>
  );
}

/** Things a worker holds or uses, drawn relative to the sprite's top-left corner. */
function Hammer({ x, y, style }: { x: number; y: number; style: CSSProperties }) {
  // Held in the right hand; swings down onto the bricks.
  return (
    <g className={animated("anim-hammer")} style={style} data-prop="hammer">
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

function Hurdle({ x, y, style }: { x: number; y: number; style: CSSProperties }) {
  // Slides under the worker's feet, right to left, like a course rolling past.
  return (
    <g className={animated("anim-hurdle")} style={style} data-prop="hurdle">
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

function Worker({
  ticket,
  colour,
  x,
  y,
  index,
  animation,
}: {
  ticket: Ticket;
  colour: string;
  x: number;
  y: number;
  /** Position in the room; left out while walking. */
  index?: number;
  animation: RoomAnimation | "walk" | "still";
}) {
  // Stagger the loops so a room does not move in lockstep.
  const step = index ?? 0;
  const delay: CSSProperties = { animationDelay: `${-((step % WORKER_COLUMNS) * 0.4 + Math.floor(step / WORKER_COLUMNS) * 0.2)}s` };
  const bodyAnimation = animation === "walk" ? "anim-walk" : animation === "still" ? null : BODY_ANIMATION[animation];
  const palette = { ...SPRITE_COLOURS, H: colour };
  const sprite = animation === "cheer" ? CHEER_SPRITE : WORKER_SPRITE;

  return (
    <g
      data-worker={ticket.id}
      data-project={ticket.project}
      data-helmet={colour}
      data-position={index === undefined ? undefined : index + 1}
      data-priority={ticket.priority}
    >
      <title>{`${ticket.project} #${ticket.number}: ${ticket.title}`}</title>
      {animation === "build" && <Bricks x={x} y={y} />}
      {animation === "obstacle-course" && <Hurdle x={x} y={y} style={delay} />}
      <g className={bodyAnimation ? animated(bodyAnimation) : undefined} style={bodyAnimation ? delay : undefined} data-body>
        {spritePixels(sprite, x, y, palette)}
        <Eyes
          x={x}
          y={y}
          className={animation === "look-around" ? animated("anim-look") : undefined}
          style={animation === "look-around" ? delay : undefined}
        />
        {animation === "inspect" && <Clipboard x={x} y={y} />}
      </g>
      {animation === "build" && <Hammer x={x} y={y} style={delay} />}
      {animation === "wave-flag" && <RedFlag x={x} y={y} style={delay} />}
      {/* The issue number never moves, so it stays readable whatever the worker does. */}
      <text
        x={x + WORKER_WIDTH / 2}
        y={y + WORKER_HEIGHT + 13}
        textAnchor="middle"
        fontSize={10}
        fill={COLOURS.text}
        data-worker-label
      >
        #{ticket.number}
      </text>
    </g>
  );
}

/** The inspector in In review, sweeping a magnifying glass over the work to its left. */
function Inspector({ x, y }: { x: number; y: number }) {
  return (
    <g data-station="inspector">
      <title>Inspector</title>
      {spritePixels(WORKER_SPRITE, x, y, INSPECTOR_COLOURS)}
      <Eyes x={x - PIXEL} y={y} />
      <g className={animated("anim-magnify")} data-prop="magnifier">
        <rect x={x - 5} y={y + 24} width={6} height={2} fill={COLOURS.doorFrame} />
        <rect x={x - 14} y={y + 16} width={10} height={10} fill={COLOURS.liftCable} />
        <rect x={x - 12} y={y + 18} width={6} height={6} fill={COLOURS.lens} />
      </g>
    </g>
  );
}

/** The rocket in Deploying, with a flickering flame. */
function Rocket({ x, y }: { x: number; y: number }) {
  return (
    <g data-station="rocket">
      <title>Rocket</title>
      <rect x={x + 10} y={y - 4} width={4} height={4} fill={COLOURS.rocketTrim} />
      <rect x={x + 8} y={y} width={8} height={4} fill={COLOURS.rocketTrim} />
      <rect x={x + 6} y={y + 4} width={12} height={28} fill={COLOURS.rocketBody} />
      <rect x={x + 9} y={y + 10} width={6} height={6} fill={COLOURS.rocketWindow} />
      <rect x={x + 2} y={y + 22} width={4} height={12} fill={COLOURS.rocketTrim} />
      <rect x={x + 18} y={y + 22} width={4} height={12} fill={COLOURS.rocketTrim} />
      <rect x={x + 8} y={y + 32} width={8} height={4} fill={COLOURS.liftShaft} />
      <g className={animated("anim-flame")} data-prop="flame">
        <rect x={x + 8} y={y + 36} width={8} height={7} fill={COLOURS.flameOuter} />
        <rect x={x + 10} y={y + 36} width={4} height={4} fill={COLOURS.flameInner} />
      </g>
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
            i % 2 === 0 ? <rect key={i} x={gridLeft + i * 8} y={top} width={8} height={4} fill={COLOURS.sign} /> : null,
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
      const { door } = room;
      return (
        <g data-prop="exit">
          <rect x={door.x - 2} y={door.y - 16} width={door.width + 4} height={12} fill={COLOURS.exit} />
          <text
            x={door.x + door.width / 2}
            y={door.y - 7}
            fontSize={9}
            fontWeight="bold"
            textAnchor="middle"
            fill={COLOURS.text}
          >
            EXIT
          </text>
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
}: {
  contents: RoomContents;
  colours: Map<string, string>;
  /** Workers still on their way to this room: their slot stays empty until they arrive. */
  walking: ReadonlySet<string>;
}) {
  const { lane, room, count, workers, overflow, animation, station } = contents;
  const { door } = room;
  const right = room.x + room.width;
  const stationSlot = workerSlot(room, workers.length);
  return (
    <g data-lane={lane.id} data-count={count} data-animation={animation}>
      <rect x={room.x} y={room.y} width={room.width} height={room.height} fill={COLOURS.wall} />
      <rect
        x={room.x + WALL}
        y={room.y + WALL}
        width={room.width - 2 * WALL}
        height={room.height - WALL}
        fill={lane.id === "needs-human" ? COLOURS.roomNeedsHuman : COLOURS.room}
      />
      <rect
        x={room.x + WALL}
        y={room.y + WALL}
        width={room.width - 2 * WALL}
        height={ROOM_HEADER_HEIGHT - WALL}
        fill={COLOURS.header}
      />
      <text x={room.x + WALL + 8} y={room.y + 26} fontSize={15} fontWeight="bold" fill={COLOURS.text}>
        {lane.title}
      </text>
      <text
        x={right - WALL - 8}
        y={room.y + 26}
        fontSize={15}
        fontWeight="bold"
        textAnchor="end"
        fill={COLOURS.text}
        data-room-count
      >
        {count}
      </text>
      {overflow > 0 && (
        <g data-overflow={overflow}>
          <rect x={right - WALL - 82} y={room.y + 11} width={40} height={20} fill={COLOURS.sign} />
          <text
            x={right - WALL - 62}
            y={room.y + 26}
            fontSize={14}
            fontWeight="bold"
            textAnchor="middle"
            fill={COLOURS.signText}
          >
            +{overflow}
          </text>
        </g>
      )}

      {/* Door onto the walkway */}
      <rect x={door.x - 3} y={door.y - 3} width={door.width + 6} height={door.height + 3} fill={COLOURS.doorFrame} />
      <rect x={door.x} y={door.y} width={door.width} height={door.height} fill={COLOURS.door} />
      <rect x={door.x + door.width - 8} y={door.y + door.height / 2} width={4} height={4} fill={COLOURS.sign} />

      <RoomProps contents={contents} />
      {station && animation === "inspect" && <Inspector x={stationSlot.x} y={stationSlot.y} />}
      {station && animation === "board-rocket" && <Rocket x={stationSlot.x} y={stationSlot.y} />}

      {workers.map((ticket, index) => {
        if (walking.has(ticket.id)) return null;
        const slot = workerSlot(room, index);
        return (
          <Worker
            key={ticket.id}
            ticket={ticket}
            colour={colours.get(ticket.project) ?? COLOURS.text}
            x={slot.x}
            y={slot.y}
            index={index}
            animation={animation}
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
}: {
  ticket: Ticket;
  walk: Walk;
  now: number;
  colour: string;
  dropClip: string;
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
      {WALKWAYS.map((walkway) => (
        <g key={walkway.floor} data-walkway={walkway.floor}>
          <rect x={walkway.x} y={walkway.y} width={walkway.width} height={walkway.height} fill={COLOURS.wallDark} />
          <rect x={walkway.x} y={walkway.floorY - 8} width={walkway.width} height={8} fill={COLOURS.walkway} />
          <rect x={walkway.x} y={walkway.floorY - 8} width={walkway.width} height={2} fill={COLOURS.walkwayEdge} />
          <rect x={walkway.x} y={walkway.floorY} width={walkway.width + LIFT.width} height={12} fill={COLOURS.slab} />
        </g>
      ))}
      <g data-lift>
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
        <text x={cableX} y={LIFT.y + 14} fontSize={11} fontWeight="bold" textAnchor="middle" fill={COLOURS.text}>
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
      <rect x={SIGN.x} y={SIGN.y} width={SIGN.width} height={SIGN.height} fill={COLOURS.sign} />
      <rect x={SIGN.x + 4} y={SIGN.y + 4} width={SIGN.width - 8} height={SIGN.height - 8} fill={COLOURS.signPanel} />
      <text x={SIGN.x + 16} y={SIGN.y + 32} fontSize={18} fontWeight="bold" fill={COLOURS.sign} data-sign-status>
        {sign.status}
      </text>
      {sign.status === "Idle" && (
        <text x={SIGN.x + 16} y={SIGN.y + 50} fontSize={12} fill={COLOURS.text}>
          {plural(sign.waiting, "ticket waiting", "tickets waiting")}
        </text>
      )}
      {sign.tickets.map((ticket, index) => {
        const slot = signEntrySlot(index);
        return (
          <g key={ticket.id} data-sign-ticket={ticket.id}>
            <title>{`${ticket.project} #${ticket.number}: ${ticket.title}`}</title>
            <rect x={slot.x} y={slot.y - 9} width={9} height={9} fill={colours.get(ticket.project) ?? COLOURS.text} />
            <text x={slot.x + 14} y={slot.y} fontSize={11} fill={COLOURS.text}>
              {`${ticket.project} #${ticket.number}`}
            </text>
          </g>
        );
      })}
      {sign.overflow > 0 && (
        <text x={lastSlot.x + 14} y={lastSlot.y} fontSize={11} fontWeight="bold" fill={COLOURS.sign} data-sign-overflow>
          +{sign.overflow} more
        </text>
      )}
    </g>
  );
}

function sceneLabel(sign: SignContents): string {
  if (sign.status === "Idle") return `Factory scene. Idle, ${plural(sign.waiting, "ticket waiting", "tickets waiting")}.`;
  const tickets = sign.tickets.map((ticket) => `${ticket.project} #${ticket.number}`);
  if (sign.overflow > 0) tickets.push(`${sign.overflow} more`);
  return `Factory scene. Working on ${tickets.join(", ")}.`;
}

// The legend uses inline styles so the colour chips are visible without any utility CSS.
const LEGEND_ROW_STYLE: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  columnGap: "1.5rem",
  rowGap: "0.5rem",
  margin: 0,
  padding: 0,
  listStyle: "none",
};

const LEGEND_ITEM_STYLE: CSSProperties = { display: "flex", alignItems: "center", gap: "0.5rem" };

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
    <div style={{ ...LEGEND_ROW_STYLE, fontSize: "0.875rem" }}>
      <span id="legend-heading" style={{ fontWeight: 600 }}>
        Helmet colours
      </span>
      <ul aria-labelledby="legend-heading" style={LEGEND_ROW_STYLE} data-legend>
        {[...colours].map(([project, colour]) => (
          <li key={project} style={LEGEND_ITEM_STYLE} data-project={project} data-helmet={colour}>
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
export function FactoryScene({ tickets }: { tickets: readonly Ticket[] }) {
  const { motion, now } = useWorkerMotion(tickets);
  const dropClip = useId();
  const rooms = roomContents(tickets);
  const sign = signContents(tickets);
  const colours = helmetColours(tickets.map((ticket) => ticket.project));
  const byId = new Map(tickets.map((ticket) => [ticket.id, ticket]));
  const walkers = [...motion.walks]
    .filter(([id, walk]) => byId.has(id) && !walkDone(walk, now))
    .map(([id, walk]) => ({ ticket: byId.get(id) as Ticket, walk }));
  const walking = new Set(walkers.map(({ ticket }) => ticket.id));
  const riding = walkers.map(({ walk }) => walkPosition(walk, now)).find((position) => position.place.kind === "lift");
  const inbox = ROOM_BY_LANE.inbox;
  const colourOf = (ticket: Ticket) => colours.get(ticket.project) ?? COLOURS.text;
  const description = rooms
    .map(({ lane, count }) => `${lane.title}: ${count} ${count === 1 ? "ticket" : "tickets"}`)
    .join(", ");

  return (
    <figure className="flex flex-col gap-3" data-scene>
      <HelmetLegend colours={colours} />
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
          className="block h-auto w-full min-w-[880px] font-mono"
          shapeRendering="crispEdges"
          role="img"
          aria-label={sceneLabel(sign)}
        >
          <rect width={SCENE_WIDTH} height={SCENE_HEIGHT} fill={COLOURS.sky} />
          <StatusSign sign={sign} colours={colours} />
          <defs>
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
          <Building liftCarY={riding ? riding.point.y - LIFT.car.height : undefined} />
          {rooms.map((contents) => (
            <Room key={contents.lane.id} contents={contents} colours={colours} walking={walking} />
          ))}
          {[...motion.leaving.values()].map((item) => (
            <Fading key={item.ticket.id} item={item} colour={colourOf(item.ticket)} />
          ))}
          {walkers.map(({ ticket, walk }) => (
            <Walker key={ticket.id} ticket={ticket} walk={walk} now={now} colour={colourOf(ticket)} dropClip={dropClip} />
          ))}
        </svg>
      </div>
      <figcaption className="sr-only">{description}</figcaption>
    </figure>
  );
}
