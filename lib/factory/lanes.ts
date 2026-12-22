import type { LaneId, Priority } from "./types";

export interface Lane {
  id: LaneId;
  title: string;
  label: string;
}

/** All lanes, in the order a ticket moves through the factory. */
export const LANES: readonly Lane[] = [
  { id: "inbox", title: "Inbox", label: "status:inbox" },
  { id: "ready", title: "Ready", label: "status:ready" },
  { id: "in-progress", title: "In progress", label: "status:in-progress" },
  { id: "in-review", title: "In review", label: "status:in-review" },
  { id: "testing", title: "Testing", label: "status:testing" },
  { id: "deploying", title: "Deploying", label: "status:deploying" },
  { id: "done", title: "Done", label: "status:done" },
  { id: "needs-human", title: "Needs human", label: "status:needs-human" },
];

/** Lanes where the factory is actively working on a ticket. */
export const ACTIVE_LANES: readonly LaneId[] = ["in-progress", "in-review", "testing", "deploying"];

/** Lanes where tickets wait for the factory to pick them up. */
export const WAITING_LANES: readonly LaneId[] = ["inbox", "ready"];

const laneByLabel = new Map(LANES.map((lane) => [lane.label, lane.id]));

/**
 * The lane for a set of label names, or null when no status label is present.
 * If several status labels are present, Needs human wins; otherwise the first one found.
 */
export function laneFromLabels(labels: readonly string[]): LaneId | null {
  const lanes = labels
    .map((label) => laneByLabel.get(label.trim().toLowerCase()))
    .filter((lane): lane is LaneId => lane !== undefined);
  if (lanes.includes("needs-human")) return "needs-human";
  return lanes[0] ?? null;
}

/** Priority from a `p1` / `priority:p1` style label. Defaults to p2. */
export function priorityFromLabels(labels: readonly string[]): Priority {
  for (const raw of labels) {
    const match = /^(?:priority:\s*)?(p[123])$/.exec(raw.trim().toLowerCase());
    if (match) return match[1] as Priority;
  }
  return "p2";
}

/** The lane after `lane`, or null when there is none (Done and Needs human are terminal). */
export function nextLane(lane: LaneId): LaneId | null {
  const flow: LaneId[] = ["inbox", "ready", "in-progress", "in-review", "testing", "deploying", "done"];
  const index = flow.indexOf(lane);
  if (index === -1 || index === flow.length - 1) return null;
  return flow[index + 1];
}
