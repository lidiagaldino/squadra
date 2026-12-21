import { check, sleep } from "k6";
import http from "k6/http";
import { Counter, Rate, Trend } from "k6/metrics";

const baseUrl = __ENV.BASE_URL;
const championshipId = __ENV.CHAMPIONSHIP_ID;
const categoryId = __ENV.CATEGORY_ID;
const teamId = __ENV.TEAM_ID;
const search = __ENV.ATHLETE_QUERY || "Atleta Performance";
const cookie = open(__ENV.COOKIE_FILE).trim();

if (!baseUrl || !championshipId || !categoryId || !teamId || !cookie) {
  throw new Error("Set the local performance URL, scope IDs, and cookie file.");
}

const routes = [
  {
    name: "championship_listing",
    path: "/api/v1/championships?limit=20",
    duration: new Trend("championship_listing_ms", true),
  },
  {
    name: "category_listing",
    path: `/championships/${encodeURIComponent(championshipId)}/categories`,
    duration: new Trend("category_listing_ms", true),
  },
  {
    name: "team_listing",
    path: `/championships/${encodeURIComponent(championshipId)}/teams?categoryId=${encodeURIComponent(categoryId)}`,
    duration: new Trend("team_listing_ms", true),
  },
  {
    name: "athlete_search",
    path: `/championships/${encodeURIComponent(championshipId)}/athletes?q=${encodeURIComponent(search)}`,
    duration: new Trend("athlete_search_ms", true),
  },
  {
    name: "roster_listing",
    path: `/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams/${encodeURIComponent(teamId)}/roster`,
    duration: new Trend("roster_listing_ms", true),
  },
];

const requestErrors = new Rate("squadra_request_errors");
const pageRequests = new Counter("squadra_page_requests");

export const options = {
  summaryTrendStats: ["min", "med", "avg", "p(90)", "p(95)", "p(99)", "max"],
  scenarios: {
    authenticated_reads: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || "5"),
      duration: __ENV.DURATION || "30s",
    },
  },
  thresholds: {
    squadra_request_errors: ["rate==0"],
  },
};

export default function () {
  const route = routes[__ITER % routes.length];
  const response = http.get(`${baseUrl}${route.path}`, {
    headers: {
      Cookie: cookie,
      Accept: "text/html,application/json",
      Host: __ENV.PUBLIC_HOST || new URL(baseUrl).host,
    },
    redirects: 0,
    tags: { name: route.name },
  });

  route.duration.add(response.timings.duration);
  pageRequests.add(1, { route: route.name });
  const ok = check(response, {
    [`${route.name} returns an authenticated page`]: (result) =>
      result.status === 200,
  });
  if (!ok) {
    console.error(
      `Authenticated read failed: ${route.name}; status=${response.status}`,
    );
  }
  requestErrors.add(!ok, { route: route.name });
  sleep(0.1);
}
