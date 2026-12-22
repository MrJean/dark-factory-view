export type LaneId =
  | "inbox"
  | "ready"
  | "in-progress"
  | "in-review"
  | "testing"
  | "deploying"
  | "done"
  | "needs-human";

export type Priority = "p1" | "p2" | "p3";

export interface Ticket {
  /** Unique key, e.g. "dark-factory-view#12". */
  id: string;
  /** Repository name. */
  project: string;
  number: number;
  title: string;
  url: string;
  lane: LaneId;
  priority: Priority;
  state: "open" | "closed";
  /** ISO timestamps. */
  createdAt: string;
  updatedAt: string;
}

/** The subset of a GitHub search API issue item that the factory reads. */
export interface GitHubIssue {
  number: number;
  title: string;
  html_url: string;
  repository_url: string;
  state: string;
  created_at: string;
  updated_at: string;
  labels: Array<{ name?: string } | string>;
  pull_request?: unknown;
}
