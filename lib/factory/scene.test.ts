import { describe, expect, it } from "vitest";
import { demoTickets } from "./demo";
import { ROOM_ANIMATION, STALE_AFTER_MS, isStale, roomContents, sceneMood, signContents } from "./scene";
import type { LaneId, Ticket } from "./types";

const NOW = Date.parse("2026-12-22T12:00:00Z");

function ticket(lane: LaneId, updatedAgo: number): Ticket {
  return {
    id: `p#${lane}-${updatedAgo}`,
    project: "p",
    number: 1,
    title: "T",
    url: "https://example.com/1",
    lane,
    priority: "p2",
    state: "open",
    createdAt: new Date(NOW - 10 * STALE_AFTER_MS).toISOString(),
    updatedAt: new Date(NOW - updatedAgo).toISOString(),
  };
}

describe("isStale", () => {
  const MINUTE = 60_000;

  it("is true for a working-lane ticket with no update for 60 minutes or more", () => {
    for (const lane of ["in-progress", "in-review", "testing", "deploying"] as const) {
      expect(isStale(ticket(lane, 60 * MINUTE), NOW), lane).toBe(true);
      expect(isStale(ticket(lane, 2 * 60 * MINUTE), NOW), lane).toBe(true);
      expect(isStale(ticket(lane, 59 * MINUTE + 59_000), NOW), lane).toBe(false);
      expect(isStale(ticket(lane, 0), NOW), lane).toBe(false);
    }
  });

  it("is never true outside the working lanes", () => {
    for (const lane of ["inbox", "ready", "done", "needs-human"] as const) {
      expect(isStale(ticket(lane, 10 * 60 * MINUTE), NOW), lane).toBe(false);
    }
  });
});

describe("sceneMood", () => {
  it("idle: dimmed, no warning light, nobody asleep", () => {
    const mood = sceneMood(demoTickets("idle", NOW), NOW);
    expect(mood.idle).toBe(true);
    expect(mood.warning).toBe(false);
    expect(mood.stale.size).toBe(0);
  });

  it("busy: not dimmed, warning light on for its needs-human ticket, nobody asleep", () => {
    const mood = sceneMood(demoTickets("busy", NOW), NOW);
    expect(mood.idle).toBe(false);
    expect(mood.warning).toBe(true);
    expect(mood.stale.size).toBe(0);
  });

  it("stuck: warning light on", () => {
    expect(sceneMood(demoTickets("stuck", NOW), NOW).warning).toBe(true);
  });

  it("stale: exactly the In progress ticket is asleep", () => {
    const tickets = demoTickets("stale", NOW);
    const mood = sceneMood(tickets, NOW);
    const inProgress = tickets.filter((t) => t.lane === "in-progress");
    expect([...mood.stale]).toEqual(inProgress.map((t) => t.id));
    expect(mood.idle).toBe(false);
  });
});

describe("roomContents", () => {
  it("caps a room at 12 workers and counts the rest as overflow", () => {
    const ready = roomContents(demoTickets("crowded", NOW)).find((r) => r.lane.id === "ready")!;
    expect(ready.count).toBe(15);
    expect(ready.workers).toHaveLength(12);
    expect(ready.overflow).toBe(3);
  });

  it("shows every ticket when a room has 12 or fewer", () => {
    const tickets = demoTickets("busy", NOW);
    const rooms = roomContents(tickets);
    expect(rooms).toHaveLength(8);
    expect(rooms.reduce((sum, r) => sum + r.workers.length, 0)).toBe(tickets.length);
    expect(rooms.every((r) => r.overflow === 0 && r.room.lane === r.lane.id)).toBe(true);
  });

  it("gives every room its own animation", () => {
    const rooms = roomContents(demoTickets("busy", NOW));
    expect(new Set(rooms.map((r) => r.animation)).size).toBe(8);
    expect(Object.keys(ROOM_ANIMATION)).toHaveLength(8);
  });

  it("orders Ready workers p1, p2, p3, then oldest first", () => {
    const ready = roomContents(demoTickets("busy", NOW)).find((r) => r.lane.id === "ready")!;
    // busy Ready: playground #18 (p1), view #9 (p2), docs #3 (p3).
    expect(ready.workers.map((t) => t.id)).toEqual([
      "dark-factory-playground#18",
      "dark-factory-view#9",
      "dark-factory-docs#3",
    ]);
    const crowded = roomContents(demoTickets("crowded", NOW)).find((r) => r.lane.id === "ready")!;
    const p1 = crowded.workers.filter((t) => t.priority === "p1");
    expect(crowded.workers.slice(0, p1.length)).toEqual(p1);
    for (let i = 1; i < p1.length; i += 1) {
      expect(Date.parse(p1[i - 1].createdAt)).toBeLessThan(Date.parse(p1[i].createdAt));
    }
  });

  it("leaves one slot free for the inspector and the rocket", () => {
    const many = demoTickets("crowded", NOW)
      .filter((t) => t.lane === "ready")
      .flatMap((t) => [
        { ...t, id: `${t.id}-r`, lane: "in-review" as const },
        { ...t, id: `${t.id}-d`, lane: "deploying" as const },
      ]);
    const rooms = roomContents(many);
    for (const lane of ["in-review", "deploying"]) {
      const room = rooms.find((r) => r.lane.id === lane)!;
      expect(room.station).toBe(true);
      expect(room.workers).toHaveLength(11);
      expect(room.overflow).toBe(4);
    }
  });

  it("takes the cap as a parameter", () => {
    const ready = roomContents(demoTickets("crowded", NOW), 5).find((r) => r.lane.id === "ready")!;
    expect(ready.workers).toHaveLength(5);
    expect(ready.overflow).toBe(10);
  });
});

describe("signContents", () => {
  it("busy: Working on, with every ticket in In progress, In review, Testing and Deploying", () => {
    const tickets = demoTickets("busy", NOW);
    const sign = signContents(tickets);
    expect(sign.status).toBe("Working on");
    expect(sign.overflow).toBe(0);
    const active = tickets.filter((t) => ["in-progress", "in-review", "testing", "deploying"].includes(t.lane));
    expect(sign.tickets.map((t) => t.id).sort()).toEqual(active.map((t) => t.id).sort());
  });

  it("idle: Idle, with the number of tickets waiting", () => {
    const sign = signContents(demoTickets("idle", NOW));
    expect(sign).toMatchObject({ status: "Idle", tickets: [], overflow: 0, waiting: 5 });
  });

  it("shows '+N more' in the last place when the active tickets do not fit", () => {
    const busy = demoTickets("busy", NOW).filter((t) => t.lane === "in-progress");
    const many: Ticket[] = Array.from({ length: 15 }, (_, i) => ({ ...busy[0], id: `x#${i}`, number: i }));
    const sign = signContents(many, 12);
    expect(sign.tickets).toHaveLength(11);
    expect(sign.overflow).toBe(4);
    expect(signContents(many.slice(0, 12), 12)).toMatchObject({ overflow: 0 });
  });
});
