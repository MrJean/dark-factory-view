/**
 * Which GitHub issues the status page shows. Everything here is public: the page calls the
 * GitHub search API from the browser without a token.
 */
export interface FactoryConfig {
  /** GitHub user or organisation that owns the factory projects. */
  owner: string;
  /** Repositories to search. Leave empty to search every repository of `owner`. */
  repos: string[];
  /** Repositories never to show, even when they match. */
  excludedRepos: string[];
}

export const factoryConfig: FactoryConfig = {
  owner: "MrJean",
  repos: ["dark-factory-playground", "dark-factory-view"],
  excludedRepos: [],
};

/** How often live data is refreshed. Each refresh makes 2 search requests (4 per minute). */
export const LIVE_REFRESH_MS = 30_000;

/** Closed Deploying / Done tickets stay visible this long after their last update. */
export const CLOSED_TICKET_WINDOW_MS = 24 * 60 * 60 * 1000;
