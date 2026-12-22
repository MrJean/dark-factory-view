import { describe, expect, it } from "vitest";
import { issueToTicket, issuesToTickets } from "./issues";
import type { GitHubIssue } from "./types";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const HOUR = 3_600_000;

function issue(overrides: Partial<GitHubIssue> & { labelNames?: string[] } = {}): GitHubIssue {
  const { labelNames = ["status:ready"], ...rest } = overrides;
  return {
    number: 7,
    title: "Add About page",
    html_url: "https://github.com/MrJean/dark-factory-view/issues/7",
    repository_url: "https://api.github.com/repos/MrJean/dark-factory-view",
    state: "open",
    created_at: new Date(NOW - 10 * HOUR).toISOString(),
    updated_at: new Date(NOW - HOUR).toISOString(),
    labels: labelNames.map((name) => ({ name })),
    ...rest,
  };
}

describe("issueToTicket", () => {
  it("builds a ticket from an open issue", () => {
    expect(issueToTicket(issue({ labelNames: ["status:ready", "p1"] }), NOW)).toMatchObject({
      id: "dark-factory-view#7",
      project: "dark-factory-view",
      number: 7,
      title: "Add About page",
      url: "https://github.com/MrJean/dark-factory-view/issues/7",
      lane: "ready",
      priority: "p1",
      state: "open",
    });
  });

  it("ignores pull requests", () => {
    expect(issueToTicket(issue({ pull_request: {} }), NOW)).toBeNull();
  });

  it("ignores issues without a status label", () => {
    expect(issueToTicket(issue({ labelNames: ["bug"] }), NOW)).toBeNull();
  });

  it.each(["status:deploying", "status:done"])("keeps closed %s issues updated in the last 24 hours", (label) => {
    const ticket = issueToTicket(
      issue({ state: "closed", labelNames: [label], updated_at: new Date(NOW - 23 * HOUR).toISOString() }),
      NOW,
    );
    expect(ticket?.state).toBe("closed");
  });

  it.each(["status:deploying", "status:done"])("drops closed %s issues updated more than 24 hours ago", (label) => {
    expect(
      issueToTicket(issue({ state: "closed", labelNames: [label], updated_at: new Date(NOW - 25 * HOUR).toISOString() }), NOW),
    ).toBeNull();
  });

  it.each(["status:ready", "status:in-progress", "status:needs-human", "status:inbox"])(
    "drops closed issues labelled %s",
    (label) => {
      expect(issueToTicket(issue({ state: "closed", labelNames: [label] }), NOW)).toBeNull();
    },
  );

  it("accepts string labels", () => {
    expect(issueToTicket(issue({ labels: ["status:testing"] }), NOW)?.lane).toBe("testing");
  });
});

describe("issuesToTickets", () => {
  it("de-duplicates the same issue", () => {
    expect(issuesToTickets([issue(), issue()], NOW)).toHaveLength(1);
  });
});
