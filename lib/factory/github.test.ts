import { describe, expect, it, vi } from "vitest";
import { buildSearchQueries, fetchTickets, GitHubUnavailableError, RateLimitError } from "./github";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const config = { owner: "MrJean", repos: ["dark-factory-playground", "dark-factory-view"], excludedRepos: ["old"] };

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, ...init });
}

describe("buildSearchQueries", () => {
  it("searches open issues and closed issues from the last 24 hours in the configured repos", () => {
    expect(buildSearchQueries(config, NOW)).toEqual([
      "is:issue is:open repo:MrJean/dark-factory-playground repo:MrJean/dark-factory-view -repo:MrJean/old",
      "is:issue is:closed updated:>=2026-12-21T12:00:00Z repo:MrJean/dark-factory-playground repo:MrJean/dark-factory-view -repo:MrJean/old",
    ]);
  });

  it("searches all repos of the owner when no repos are listed", () => {
    expect(buildSearchQueries({ owner: "MrJean", repos: [], excludedRepos: [] }, NOW)[0]).toBe("is:issue is:open user:MrJean");
  });
});

describe("fetchTickets", () => {
  it("makes 2 unauthenticated requests and returns the tickets", async () => {
    const fetchFn = vi.fn(async () =>
      json({
        items: [
          {
            number: 3,
            title: "Hello",
            html_url: "https://github.com/MrJean/dark-factory-view/issues/3",
            repository_url: "https://api.github.com/repos/MrJean/dark-factory-view",
            state: "open",
            created_at: "2026-12-22T10:00:00Z",
            updated_at: "2026-12-22T11:00:00Z",
            labels: [{ name: "status:inbox" }],
          },
        ],
      }),
    );
    const tickets = await fetchTickets(fetchFn, NOW, config);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetchFn.mock.calls as unknown as [string, RequestInit][]) {
      expect(url.startsWith("https://api.github.com/search/issues?")).toBe(true);
      expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
    }
    expect(tickets).toHaveLength(1);
    expect(tickets[0].lane).toBe("inbox");
  });

  it("throws a RateLimitError with the reset time", async () => {
    const fetchFn = vi.fn(async () =>
      json({ message: "API rate limit exceeded" }, {
        status: 403,
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(NOW / 1000 + 42) },
      }),
    );
    const error = await fetchTickets(fetchFn, NOW, config).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitError);
    expect((error as RateLimitError).resetAt).toBe(NOW + 42_000);
  });

  it("treats 429 with retry-after as a rate limit", async () => {
    const fetchFn = vi.fn(async () => json({}, { status: 429, headers: { "retry-after": "30" } }));
    const error = await fetchTickets(fetchFn, NOW, config).catch((e: unknown) => e);
    expect((error as RateLimitError).resetAt).toBe(NOW + 30_000);
  });

  it("throws GitHubUnavailableError when the network fails", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(fetchTickets(fetchFn, NOW, config)).rejects.toBeInstanceOf(GitHubUnavailableError);
  });

  it("throws GitHubUnavailableError on a server error", async () => {
    const fetchFn = vi.fn(async () => json({}, { status: 502 }));
    await expect(fetchTickets(fetchFn, NOW, config)).rejects.toBeInstanceOf(GitHubUnavailableError);
  });
});
