"use client";

import { useState } from "react";
import { groupByLane, summarize, type BoardSummary } from "@/lib/factory/board";
import type { StatusState } from "@/lib/factory/status";
import { clockTime, timeAgo } from "@/lib/factory/time";
import type { Ticket } from "@/lib/factory/types";
import { FactoryScene } from "./FactoryScene";

export type BoardView = "scene" | "list";

interface StatusBoardProps {
  state: StatusState;
  now: number;
  demoMode: string | null;
}

function TicketItem({ ticket, now }: { ticket: Ticket; now: number }) {
  return (
    <li className="rounded border border-zinc-300 p-2 dark:border-zinc-700">
      <a href={ticket.url} className="font-medium underline" target="_blank" rel="noopener noreferrer">
        {ticket.project} #{ticket.number}
      </a>{" "}
      <span>{ticket.title}</span>
      <div className="text-sm text-zinc-600 dark:text-zinc-400">
        <span>Priority {ticket.priority}</span> · <span>updated {timeAgo(ticket.updatedAt, now)}</span>
      </div>
    </li>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function StatusBoard({ state, now, demoMode }: StatusBoardProps) {
  const { tickets, lastUpdated, error, rateLimitedUntil } = state;

  return (
    <div className="flex flex-col gap-6">
      {demoMode && <p className="text-sm">Demo mode “{demoMode}”: sample data, no GitHub calls.</p>}

      <p aria-live="polite">
        {lastUpdated === null
          ? "Loading tickets…"
          : `Last updated ${clockTime(lastUpdated)} (${timeAgo(lastUpdated, now)})`}
      </p>

      {error && (
        <p role="alert" className="rounded border border-amber-500 bg-amber-50 p-3 dark:bg-amber-950">
          GitHub is unreachable.{" "}
          {lastUpdated !== null
            ? `Showing the last known tickets from ${clockTime(lastUpdated)}.`
            : "No tickets loaded yet."}{" "}
          Retrying automatically.
        </p>
      )}

      {rateLimitedUntil !== null && (
        <p role="alert" className="rounded border border-amber-500 bg-amber-50 p-3 dark:bg-amber-950">
          GitHub rate limit reached. Refreshing resumes at {clockTime(rateLimitedUntil)}.
        </p>
      )}

      {tickets !== null && <Board tickets={tickets} now={now} />}
    </div>
  );
}

function Board({ tickets, now }: { tickets: Ticket[]; now: number }) {
  const [view, setView] = useState<BoardView>("scene");
  const summary = summarize(tickets);

  return (
    <>
      {summary.needsHuman > 0 && (
        <p role="status" className="rounded border-2 border-red-600 bg-red-50 p-3 text-lg font-semibold dark:bg-red-950">
          {plural(summary.needsHuman, "ticket needs you", "tickets need you")}
        </p>
      )}

      {/* In the scene view the status is on the sign inside the scene, so it is only shown here for the list. */}
      {view === "list" && <Activity summary={summary} now={now} />}

      <div>
        <button
          type="button"
          onClick={() => setView(view === "scene" ? "list" : "scene")}
          className="rounded border border-zinc-400 px-3 py-1 font-medium hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800"
        >
          {view === "scene" ? "Show list view" : "Show factory scene"}
        </button>
      </div>

      {view === "scene" ? <FactoryScene tickets={tickets} now={now} /> : <LaneList tickets={tickets} now={now} />}
    </>
  );
}

/** "Working on" with the active tickets, or "Idle" with the number waiting. */
function Activity({ summary, now }: { summary: BoardSummary; now: number }) {
  return (
    <section aria-labelledby="activity-heading">
      {summary.idle ? (
        <>
          <h2 id="activity-heading" className="text-xl font-semibold">
            Idle
          </h2>
          <p>{plural(summary.waiting, "ticket waiting", "tickets waiting")}</p>
        </>
      ) : (
        <>
          <h2 id="activity-heading" className="text-xl font-semibold">
            Working on
          </h2>
          <ul className="mt-2 flex flex-col gap-2">
            {summary.active.map((ticket) => (
              <TicketItem key={ticket.id} ticket={ticket} now={now} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** The list view: every lane with its tickets. */
function LaneList({ tickets, now }: { tickets: Ticket[]; now: number }) {
  const groups = groupByLane(tickets);
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-list-view>
      {groups.map(({ lane, tickets: laneTickets }) => (
        <section key={lane.id} aria-labelledby={`lane-${lane.id}`} data-lane={lane.id} data-count={laneTickets.length}>
          <h2 id={`lane-${lane.id}`} className="text-lg font-semibold">
            {lane.title} <span className="font-normal">({laneTickets.length})</span>
          </h2>
          {laneTickets.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">No tickets</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {laneTickets.map((ticket) => (
                <TicketItem key={ticket.id} ticket={ticket} now={now} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
