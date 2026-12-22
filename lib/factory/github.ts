import { CLOSED_TICKET_WINDOW_MS, factoryConfig, type FactoryConfig } from "./config";
import { issuesToTickets } from "./issues";
import type { GitHubIssue, Ticket } from "./types";

const SEARCH_URL = "https://api.github.com/search/issues";

/** GitHub refused the request because the rate limit is used up. */
export class RateLimitError extends Error {
  constructor(public readonly resetAt: number) {
    super("GitHub rate limit reached");
    this.name = "RateLimitError";
  }
}

/** GitHub could not be reached or answered with an error. */
export class GitHubUnavailableError extends Error {
  constructor(message = "GitHub is unreachable") {
    super(message);
    this.name = "GitHubUnavailableError";
  }
}

function scope(config: FactoryConfig): string[] {
  const parts =
    config.repos.length > 0
      ? config.repos.map((repo) => `repo:${config.owner}/${repo}`)
      : [`user:${config.owner}`];
  return [...parts, ...config.excludedRepos.map((repo) => `-repo:${config.owner}/${repo}`)];
}

/**
 * The two search queries for one refresh: all open issues, and closed issues updated within
 * the last 24 hours. Labels are filtered on the client.
 */
export function buildSearchQueries(config: FactoryConfig, now: number): string[] {
  const since = new Date(now - CLOSED_TICKET_WINDOW_MS).toISOString().replace(/\.\d{3}Z$/, "Z");
  const base = scope(config);
  return [
    ["is:issue", "is:open", ...base].join(" "),
    ["is:issue", "is:closed", `updated:>=${since}`, ...base].join(" "),
  ];
}

export function searchUrl(query: string): string {
  const params = new URLSearchParams({ q: query, sort: "updated", order: "desc", per_page: "100" });
  return `${SEARCH_URL}?${params.toString()}`;
}

/** When a rate-limited request may be retried, from GitHub's response headers. */
export function rateLimitResetAt(headers: Headers, now: number): number {
  const retryAfter = Number(headers.get("retry-after"));
  if (headers.get("retry-after") !== null && Number.isFinite(retryAfter)) {
    return now + retryAfter * 1000;
  }
  const reset = Number(headers.get("x-ratelimit-reset"));
  if (headers.get("x-ratelimit-reset") !== null && Number.isFinite(reset) && reset > 0) {
    return Math.max(reset * 1000, now);
  }
  return now + 60_000;
}

function isRateLimited(response: Response): boolean {
  if (response.status === 429) return true;
  return (
    response.status === 403 &&
    (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.get("retry-after") !== null)
  );
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

async function search(query: string, fetchFn: FetchFn, now: number): Promise<GitHubIssue[]> {
  let response: Response;
  try {
    response = await fetchFn(searchUrl(query), {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
  } catch {
    throw new GitHubUnavailableError();
  }
  if (isRateLimited(response)) throw new RateLimitError(rateLimitResetAt(response.headers, now));
  if (!response.ok) throw new GitHubUnavailableError(`GitHub answered ${response.status}`);
  const body = (await response.json()) as { items?: GitHubIssue[] };
  return body.items ?? [];
}

/** Loads the current tickets from GitHub. Makes exactly 2 requests, without a token. */
export async function fetchTickets(
  fetchFn: FetchFn = (input, init) => fetch(input, init),
  now: number = Date.now(),
  config: FactoryConfig = factoryConfig,
): Promise<Ticket[]> {
  const issues: GitHubIssue[] = [];
  for (const query of buildSearchQueries(config, now)) {
    issues.push(...(await search(query, fetchFn, now)));
  }
  return issuesToTickets(issues, now);
}
