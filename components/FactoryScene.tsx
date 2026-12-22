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
        <rect x={cableX - 1} y={LIFT.y} width={2} height={LIFT.car.y - LIFT.y} fill={COLOURS.liftCable} />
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

export function HelmetLegend({ colours }: { colours: Map<string, string> }) {
  if (colours.size === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      <span id="legend-heading" className="font-semibold">
        Helmet colours
      </span>
      <ul aria-labelledby="legend-heading" className="flex flex-wrap gap-x-6 gap-y-2" data-legend>
        {[...colours].map(([project, colour]) => (
          <li key={project} className="flex items-center gap-2" data-project={project} data-helmet={colour}>
            <span
              aria-hidden="true"
              className="inline-block h-4 w-4 border-2 border-zinc-900 dark:border-zinc-200"
              style={{ backgroundColor: colour }}
            />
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
