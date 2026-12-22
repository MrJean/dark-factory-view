import type { CSSProperties } from "react";
import { helmetColours } from "@/lib/factory/helmets";
import { roomContents, type RoomContents } from "@/lib/factory/scene";
import {
  LIFT,
  ROOM_HEADER_HEIGHT,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  WALKWAYS,
  WALL,
  WORKER_HEIGHT,
  WORKER_WIDTH,
  workerSlot,
} from "@/lib/factory/scene-layout";
import type { Ticket } from "@/lib/factory/types";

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
const PIXEL = WORKER_WIDTH / WORKER_SPRITE[0].length;

const SPRITE_COLOURS: Record<string, string> = {
  S: "#f1c29a",
  E: "#1b1b24",
  B: "#d9d9e0",
  O: "#3d5a80",
  K: "#2b2b33",
};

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
};

function Worker({ ticket, colour, x, y }: { ticket: Ticket; colour: string; x: number; y: number }) {
  const pixels: React.ReactNode[] = [];
  WORKER_SPRITE.forEach((row, rowIndex) => {
    [...row].forEach((cell, columnIndex) => {
      if (cell === ".") return;
      pixels.push(
        <rect
          key={`${rowIndex}-${columnIndex}`}
          x={x + columnIndex * PIXEL}
          y={y + rowIndex * PIXEL}
          width={PIXEL}
          height={PIXEL}
          fill={cell === "H" ? colour : SPRITE_COLOURS[cell]}
        />,
      );
    });
  });
  return (
    <g data-worker={ticket.id} data-project={ticket.project} data-helmet={colour}>
      <title>{`${ticket.project} #${ticket.number}: ${ticket.title}`}</title>
      {pixels}
      <text
        x={x + WORKER_WIDTH / 2}
        y={y + WORKER_HEIGHT + 13}
        textAnchor="middle"
        fontSize={10}
        fill={COLOURS.text}
      >
        #{ticket.number}
      </text>
    </g>
  );
}

function Room({ contents, colours }: { contents: RoomContents; colours: Map<string, string> }) {
  const { lane, room, count, workers, overflow } = contents;
  const { door } = room;
  const right = room.x + room.width;
  return (
    <g data-lane={lane.id} data-count={count}>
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

      {workers.map((ticket, index) => {
        const slot = workerSlot(room, index);
        return (
          <Worker
            key={ticket.id}
            ticket={ticket}
            colour={colours.get(ticket.project) ?? COLOURS.text}
            x={slot.x}
            y={slot.y}
          />
        );
      })}
    </g>
  );
}

/** Space kept clear at the top of the lift shaft for the "LIFT" label. */
const LIFT_LABEL_CLEARANCE = 20;

function Building() {
  const cableX = LIFT.x + LIFT.width / 2;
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
          height={LIFT.car.y - LIFT.y - LIFT_LABEL_CLEARANCE}
          fill={COLOURS.liftCable}
          data-lift-cable
        />
        <rect x={LIFT.car.x} y={LIFT.car.y} width={LIFT.car.width} height={LIFT.car.height} fill={COLOURS.liftCar} />
        <rect
          x={LIFT.car.x + 6}
          y={LIFT.car.y + 6}
          width={LIFT.car.width - 12}
          height={LIFT.car.height - 12}
          fill={COLOURS.liftShaft}
        />
        <text x={cableX} y={LIFT.y + 14} fontSize={11} fontWeight="bold" textAnchor="middle" fill={COLOURS.text}>
          LIFT
        </text>
      </g>
    </g>
  );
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

/** Side view of the factory: one room per lane, one worker per ticket. Static for now. */
export function FactoryScene({ tickets }: { tickets: readonly Ticket[] }) {
  const rooms = roomContents(tickets);
  const colours = helmetColours(tickets.map((ticket) => ticket.project));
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
          aria-label="Factory scene"
        >
          <rect width={SCENE_WIDTH} height={SCENE_HEIGHT} fill={COLOURS.sky} />
          <Building />
          {rooms.map((contents) => (
            <Room key={contents.lane.id} contents={contents} colours={colours} />
          ))}
        </svg>
      </div>
      <figcaption className="sr-only">{description}</figcaption>
    </figure>
  );
}
