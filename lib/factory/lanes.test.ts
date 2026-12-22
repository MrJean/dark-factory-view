import { describe, expect, it } from "vitest";
import { LANES, laneFromLabels, nextLane, priorityFromLabels } from "./lanes";

describe("laneFromLabels", () => {
  it.each([
    ["status:inbox", "inbox"],
    ["status:ready", "ready"],
    ["status:in-progress", "in-progress"],
    ["status:in-review", "in-review"],
    ["status:testing", "testing"],
    ["status:deploying", "deploying"],
    ["status:done", "done"],
    ["status:needs-human", "needs-human"],
  ])("maps %s to %s", (label, lane) => {
    expect(laneFromLabels(["bug", label, "p1"])).toBe(lane);
  });

  it("returns null without a status label", () => {
    expect(laneFromLabels([])).toBeNull();
    expect(laneFromLabels(["bug", "status:unknown"])).toBeNull();
  });

  it("prefers Needs human when several status labels are present", () => {
    expect(laneFromLabels(["status:in-progress", "status:needs-human"])).toBe("needs-human");
  });

  it("has 8 lanes", () => {
    expect(LANES.map((lane) => lane.title)).toEqual([
      "Inbox",
      "Ready",
      "In progress",
      "In review",
      "Testing",
      "Deploying",
      "Done",
      "Needs human",
    ]);
  });
});

describe("priorityFromLabels", () => {
  it("reads p1/p2/p3 and priority:pN labels", () => {
    expect(priorityFromLabels(["p1"])).toBe("p1");
    expect(priorityFromLabels(["priority:p3"])).toBe("p3");
    expect(priorityFromLabels(["P1"])).toBe("p1");
  });

  it("defaults to p2", () => {
    expect(priorityFromLabels(["bug"])).toBe("p2");
  });
});

describe("nextLane", () => {
  it("follows the factory flow and stops at Done and Needs human", () => {
    expect(nextLane("inbox")).toBe("ready");
    expect(nextLane("deploying")).toBe("done");
    expect(nextLane("done")).toBeNull();
    expect(nextLane("needs-human")).toBeNull();
  });
});
