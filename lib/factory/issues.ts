import { CLOSED_TICKET_WINDOW_MS } from "./config";
import { laneFromLabels, priorityFromLabels } from "./lanes";
import type { GitHubIssue, Ticket } from "./types";

function labelNames(issue: GitHubIssue): string[] {
  return issue.labels
    .map((label) => (typeof label === "string" ? label : label.name ?? ""))
    .filter((name) => name !== "");
}

function projectOf(issue: GitHubIssue): string {
  const parts = issue.repository_url.split("/");
  return parts[parts.length - 1] ?? "";
}

/**
 * Turns a GitHub issue into a ticket, or null when it should not be shown:
 * pull requests, issues without a status label, and closed issues unless they are
 * Deploying or Done and were updated within the last 24 hours.
 */
export function issueToTicket(issue: GitHubIssue, now: number): Ticket | null {
  if (issue.pull_request) return null;

  const labels = labelNames(issue);
  const lane = laneFromLabels(labels);
  if (!lane) return null;

  const state = issue.state === "closed" ? "closed" : "open";
  if (state === "closed") {
    if (lane !== "deploying" && lane !== "done") return null;
    const updated = Date.parse(issue.updated_at);
    if (Number.isNaN(updated) || now - updated > CLOSED_TICKET_WINDOW_MS) return null;
  }

  const project = projectOf(issue);
  return {
    id: `${project}#${issue.number}`,
    project,
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    lane,
    priority: priorityFromLabels(labels),
    state,
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
  };
}

/** Converts and de-duplicates a list of issues (the same issue can come from two queries). */
export function issuesToTickets(issues: readonly GitHubIssue[], now: number): Ticket[] {
  const byId = new Map<string, Ticket>();
  for (const issue of issues) {
    const ticket = issueToTicket(issue, now);
    if (ticket) byId.set(ticket.id, ticket);
  }
  return [...byId.values()];
}
