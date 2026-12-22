import { describe, expect, it } from "vitest";
import { groupByLane, summarize } from "./board";
import type { LaneId, Priority, Ticket } from "./types";

function ticket(number: number, lane: LaneId, priority: Priority = "p2", createdAt = "2026-12-20T00:00:00Z"): Ticket {
  return {
    id: `repo#${number}`,
    project: "repo",
    number,
    title: `Ticket ${number}`,
    url: `https://github.com/MrJean/repo/issues/${number}`,
    lane,
    priority,
    state: "open",
    createdAt,
    updatedAt: createdAt,
  };
}

describe("groupByLane", () => {
  it("returns all 8 lanes, including empty ones", () => {
    const groups = groupByLane([ticket(1, "ready")]);
    expect(groups).toHaveLength(8);
    expect(groups.map((g) => g.tickets.length)).toEqual([0, 1, 0, 0, 0, 0, 0, 0]);
  });

  it("sorts Ready by priority, then oldest first", () => {
    const tickets = [
      ticket(1, "ready", "p3", "2026-12-01T00:00:00Z"),
      ticket(2, "ready", "p1", "2026-12-10T00:00:00Z"),
      ticket(3, "ready", "p2", "2026-12-05T00:00:00Z"),
      ticket(4, "ready", "p1", "2026-12-02T00:00:00Z"),
      ticket(5, "ready", "p2", "2026-12-03T00:00:00Z"),
    ];
    const ready = groupByLane(tickets).find((g) => g.lane.id === "ready")!;
    expect(ready.tickets.map((t) => t.number)).toEqual([4, 2, 5, 3, 1]);
  });
});

describe("summarize", () => {
  it("is idle when nothing is In progress, In review, Testing or Deploying", () => {
    const summary = summarize([ticket(1, "inbox"), ticket(2, "ready"), ticket(3, "done"), ticket(4, "needs-human")]);
    expect(summary.idle).toBe(true);
    expect(summary.active).toEqual([]);
    expect(summary.waiting).toBe(2);
    expect(summary.needsHuman).toBe(1);
  });

  it.each<LaneId>(["in-progress", "in-review", "testing", "deploying"])("is not idle with a ticket in %s", (lane) => {
    const summary = summarize([ticket(1, "ready"), ticket(2, lane)]);
    expect(summary.idle).toBe(false);
    expect(summary.active.map((t) => t.number)).toEqual([2]);
  });

  it("lists active tickets in lane order", () => {
    const summary = summarize([ticket(1, "deploying"), ticket(2, "in-progress"), ticket(3, "testing")]);
    expect(summary.active.map((t) => t.number)).toEqual([2, 3, 1]);
  });
});
