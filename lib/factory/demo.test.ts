import { describe, expect, it } from "vitest";
import { summarize, groupByLane } from "./board";
import { createDemoSource, DEMO_MODES, demoModeName, demoTickets, moveOneTicket, parseDemoMode } from "./demo";
import { LANES } from "./lanes";

const NOW = Date.parse("2026-12-22T12:00:00Z");

describe("parseDemoMode", () => {
  it("accepts known modes only", () => {
    expect(parseDemoMode("busy")).toBe("busy");
    expect(parseDemoMode("nope")).toBeNull();
    expect(parseDemoMode(null)).toBeNull();
  });

  it("accepts every mode in DEMO_MODES, each with a name and description", () => {
    for (const mode of DEMO_MODES) {
      expect(parseDemoMode(mode.id)).toBe(mode.id);
      expect(demoModeName(mode.id)).toBe(mode.name);
      expect(mode.description.length).toBeGreaterThan(0);
    }
  });
});

describe("demo fixtures", () => {
  it("busy: 3 projects, every lane filled, 2 in progress, not idle", () => {
    const tickets = demoTickets("busy", NOW);
    expect(new Set(tickets.map((t) => t.project)).size).toBe(3);
    for (const group of groupByLane(tickets)) expect(group.tickets.length).toBeGreaterThan(0);
    expect(tickets.filter((t) => t.lane === "in-progress")).toHaveLength(2);
    expect(summarize(tickets).idle).toBe(false);
  });

  it("idle: nothing active, some tickets waiting", () => {
    const summary = summarize(demoTickets("idle", NOW));
    expect(summary.idle).toBe(true);
    expect(summary.waiting).toBeGreaterThan(0);
  });

  it("crowded: 15 tickets in Ready, unique ids", () => {
    expect(parseDemoMode("crowded")).toBe("crowded");
    const tickets = demoTickets("crowded", NOW);
    expect(tickets.filter((t) => t.lane === "ready")).toHaveLength(15);
    expect(new Set(tickets.map((t) => t.id)).size).toBe(tickets.length);
  });

  it("stuck: 2 tickets need a human", () => {
    expect(summarize(demoTickets("stuck", NOW)).needsHuman).toBe(2);
  });

  it("stale: one In progress ticket, last updated 2 hours ago, and nothing else being worked on", () => {
    expect(parseDemoMode("stale")).toBe("stale");
    const tickets = demoTickets("stale", NOW);
    const inProgress = tickets.filter((t) => t.lane === "in-progress");
    expect(inProgress).toHaveLength(1);
    expect(NOW - Date.parse(inProgress[0].updatedAt)).toBe(2 * 60 * 60_000);
    expect(summarize(tickets).active).toEqual(inProgress);
    expect(new Set(tickets.map((t) => t.id)).size).toBe(tickets.length);
  });

  it("busy: every working-lane ticket was updated within the last hour", () => {
    const { active } = summarize(demoTickets("busy", NOW));
    for (const ticket of active) expect(NOW - Date.parse(ticket.updatedAt)).toBeLessThan(60 * 60_000);
  });
});

describe("demo sources", () => {
  it("error: loads once, then reports GitHub as unreachable", async () => {
    const source = createDemoSource("error", () => NOW);
    await expect(source.load()).resolves.not.toHaveLength(0);
    await expect(source.load()).rejects.toThrow("GitHub is unreachable");
  });

  it("moving: moves exactly one ticket to the next lane per load, every 5 seconds", async () => {
    const source = createDemoSource("moving", () => NOW);
    expect(source.intervalMs).toBe(5_000);
    const first = await source.load();
    const second = await source.load();
    const changed = second.filter((t, i) => t.lane !== first[i].lane);
    expect(changed).toHaveLength(1);
    const before = first.find((t) => t.id === changed[0].id)!;
    const order = LANES.map((l) => l.id);
    expect(order.indexOf(changed[0].lane)).toBe(order.indexOf(before.lane) + 1);
  });

  it("moveOneTicket leaves Done tickets alone", () => {
    const tickets = demoTickets("idle", NOW).filter((t) => t.lane === "done");
    expect(moveOneTicket(tickets, 0, NOW)).toEqual(tickets);
  });
});
