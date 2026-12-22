"use client";

import { useState, type ReactNode } from "react";
import { groupByLane, summarize, type BoardSummary } from "@/lib/factory/board";
import { helmetColours } from "@/lib/factory/helmets";
import { demoModeName, type DemoMode } from "@/lib/factory/demo";
import type { StatusState } from "@/lib/factory/status";
import { clockTime, timeAgo } from "@/lib/factory/time";
import type { Priority, Ticket } from "@/lib/factory/types";
import { DemoLink, DemoMenu } from "./DemoMenu";
import { FactoryScene } from "./FactoryScene";
import { PageHeader } from "./PageHeader";

export type BoardView = "scene" | "list";

interface StatusBoardProps {
  state: StatusState;
  now: number;
  demoMode: DemoMode | null;
}

const PRIORITY_BADGE: Record<Priority, string> = {
  p1: "border-accent bg-accent text-accent-ink",
  p2: "border-edge bg-raised text-ink",
  p3: "border-edge bg-transparent text-muted",
};

function TicketItem({ ticket, now, colour }: { ticket: Ticket; now: number; colour: string }) {
  return (
    <li
      className="flex min-w-0 items-start gap-2.5 rounded-md border border-edge bg-raised px-2.5 py-2"
      data-ticket={ticket.id}
    >
      <span
        aria-hidden="true"
        data-swatch
        className="mt-1 size-3 shrink-0 border-2 border-ink"
        style={{ backgroundColor: colour }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="min-w-0 text-sm wrap-anywhere">
          <a
            href={ticket.url}
            className="font-semibold text-ink underline decoration-accent/60 underline-offset-2 hover:decoration-accent"
            target="_blank"
            rel="noopener noreferrer"
          >
            {ticket.project} #{ticket.number}
          </a>{" "}
          <span className="text-ink">{ticket.title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span
            data-priority={ticket.priority}
            className={`rounded border px-1.5 py-px font-mono font-semibold uppercase ${PRIORITY_BADGE[ticket.priority]}`}
          >
            <span className="sr-only">Priority </span>
            {ticket.priority}
          </span>
          <span>updated {timeAgo(ticket.updatedAt, now)}</span>
        </div>
      </div>
    </li>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** A notice that needs attention, such as GitHub being unreachable. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-md border border-accent border-l-4 bg-accent/10 px-3 py-2.5 text-sm text-ink"
    >
      <span aria-hidden="true" className="font-bold text-accent">
        !
      </span>
      <span>{children}</span>
    </p>
  );
}

export function StatusBoard({ state, now, demoMode }: StatusBoardProps) {
  const { tickets, lastUpdated, error, rateLimitedUntil } = state;
  const [view, setView] = useState<BoardView>("scene");

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        updated={
          lastUpdated === null
            ? "Loading tickets…"
            : `Last updated ${clockTime(lastUpdated)} (${timeAgo(lastUpdated, now)})`
        }
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {tickets !== null && (
              <button
                type="button"
                onClick={() => setView(view === "scene" ? "list" : "scene")}
                className="cursor-pointer rounded-md border border-accent bg-panel px-3 py-1.5 text-sm font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {view === "scene" ? "Show list view" : "Show factory scene"}
              </button>
            )}
            <DemoMenu active={demoMode} />
          </div>
        }
      />

      {demoMode && (
        <p className="text-sm text-ink" data-demo-notice>
          <span className="mr-2 rounded border border-edge px-1.5 py-px font-mono text-xs text-muted">demo</span>
          Demo: {demoModeName(demoMode)}. This is sample data.{" "}
          <DemoLink
            mode={null}
            className="font-semibold text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Back to live
          </DemoLink>
        </p>
      )}

      {error && (
        <Notice>
          GitHub is unreachable.{" "}
          {lastUpdated !== null
            ? `Showing the last known tickets from ${clockTime(lastUpdated)}.`
            : "No tickets loaded yet."}{" "}
          Retrying automatically.
        </Notice>
      )}

      {rateLimitedUntil !== null && (
        <Notice>GitHub rate limit reached. Refreshing resumes at {clockTime(rateLimitedUntil)}.</Notice>
      )}

      {tickets !== null && <Board tickets={tickets} now={now} view={view} />}
    </div>
  );
}

function Board({ tickets, now, view }: { tickets: Ticket[]; now: number; view: BoardView }) {
  const summary = summarize(tickets);
  const colours = helmetColours(tickets.map((ticket) => ticket.project));
  const colourOf = (ticket: Ticket) => colours.get(ticket.project) ?? "currentColor";

  return (
    <>
      {summary.needsHuman > 0 && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-md border-2 border-alarm bg-alarm-soft px-3 py-2 font-semibold text-ink"
        >
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-danger" />
          {plural(summary.needsHuman, "ticket needs you", "tickets need you")}
        </p>
      )}

      {view === "scene" ? (
        <FactoryScene tickets={tickets} now={now} />
      ) : (
        <>
          {/* In the scene view the status is on the sign inside the scene, so it is only shown here for the list. */}
          <Activity summary={summary} now={now} colourOf={colourOf} />
          <LaneList tickets={tickets} now={now} colourOf={colourOf} />
        </>
      )}
    </>
  );
}

/** "Working on" with the active tickets, or "Idle" with the number waiting. */
function Activity({
  summary,
  now,
  colourOf,
}: {
  summary: BoardSummary;
  now: number;
  colourOf: (ticket: Ticket) => string;
}) {
  return (
    <section
      aria-labelledby="activity-heading"
      className="rounded-lg border-2 border-accent bg-panel p-3"
      data-activity
    >
      {summary.idle ? (
        <>
          <h2 id="activity-heading" className="text-lg font-bold text-accent">
            Idle
          </h2>
          <p className="text-sm text-ink">{plural(summary.waiting, "ticket waiting", "tickets waiting")}</p>
        </>
      ) : (
        <>
          <h2 id="activity-heading" className="text-lg font-bold text-accent">
            Working on
          </h2>
          <ul className="mt-2 grid gap-2 md:grid-cols-2">
            {summary.active.map((ticket) => (
              <TicketItem key={ticket.id} ticket={ticket} now={now} colour={colourOf(ticket)} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function laneClasses(alarm: boolean, empty: boolean): { panel: string; heading: string; count: string } {
  if (alarm) {
    return {
      panel: "border-2 border-alarm bg-alarm-soft",
      heading: "text-danger",
      count: "border-alarm bg-alarm text-ink",
    };
  }
  if (empty) {
    return {
      panel: "border border-dashed border-edge bg-transparent",
      heading: "text-muted",
      count: "border-edge bg-transparent text-muted",
    };
  }
  return { panel: "border border-edge bg-panel", heading: "text-ink", count: "border-edge bg-raised text-ink" };
}

/** The list view: every lane as a panel with its tickets. */
function LaneList({
  tickets,
  now,
  colourOf,
}: {
  tickets: Ticket[];
  now: number;
  colourOf: (ticket: Ticket) => string;
}) {
  const groups = groupByLane(tickets);
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4" data-list-view>
      {groups.map(({ lane, tickets: laneTickets }) => {
        const empty = laneTickets.length === 0;
        const alarm = lane.id === "needs-human" && !empty;
        const style = laneClasses(alarm, empty);
        return (
          <section
            key={lane.id}
            aria-labelledby={`lane-${lane.id}`}
            data-lane={lane.id}
            data-count={laneTickets.length}
            data-empty={empty ? "true" : undefined}
            data-alarm={alarm ? "true" : undefined}
            className={`flex min-w-0 flex-col gap-2 rounded-lg p-3 ${style.panel}`}
          >
            <h2
              id={`lane-${lane.id}`}
              className={`flex items-center justify-between gap-2 text-sm font-semibold tracking-wide uppercase ${style.heading}`}
            >
              {lane.title}{" "}
              <span className={`rounded-full border px-2 py-px font-mono text-xs ${style.count}`}>
                <span className="sr-only">(</span>
                {laneTickets.length}
                <span className="sr-only">)</span>
              </span>
            </h2>
            {empty ? (
              <p className="text-sm text-muted">No tickets</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {laneTickets.map((ticket) => (
                  <TicketItem key={ticket.id} ticket={ticket} now={now} colour={colourOf(ticket)} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
