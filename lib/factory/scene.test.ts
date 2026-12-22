import { describe, expect, it } from "vitest";
import { demoTickets } from "./demo";
import { roomContents } from "./scene";

const NOW = Date.parse("2026-12-22T12:00:00Z");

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

  it("takes the cap as a parameter", () => {
    const ready = roomContents(demoTickets("crowded", NOW), 5).find((r) => r.lane.id === "ready")!;
    expect(ready.workers).toHaveLength(5);
    expect(ready.overflow).toBe(10);
  });
});
