import { check, sleep } from "k6";
import http from "k6/http";
import { Counter, Rate, Trend } from "k6/metrics";

const baseUrl = __ENV.BASE_URL;
const championshipId = __ENV.CHAMPIONSHIP_ID;
const categoryId = __ENV.CATEGORY_ID;
const cookie = open(__ENV.COOKIE_FILE).trim();
const teamSizes = (__ENV.ROSTER_TEAM_IDS || "")
  .split(",")
  .filter(Boolean)
  .map((entry) => {
    const [size, teamId] = entry.split(":");
    return { size: Number(size), teamId };
  });

if (
  !baseUrl ||
  !championshipId ||
  !categoryId ||
  !cookie ||
  teamSizes.length < 2 ||
  teamSizes.some(
    ({ size, teamId }) =>
      !Number.isInteger(size) || size < 0 || !/^[0-9a-f-]{36}$/iu.test(teamId),
  )
) {
  throw new Error("Set the isolated roster profile URL, IDs, and cookie file.");
}

const duration = new Trend("roster_page_ms", true);
const pageRequests = new Counter("roster_profile_page_requests");
const errors = new Rate("roster_profile_request_errors");
const errorsBySize = new Map(
  teamSizes.map(({ size }) => [
    size,
    new Counter(`roster_profile_errors_size_${size}`),
  ]),
);
const statusBySize = new Map(
  teamSizes.map(({ size }) => [
    size,
    new Trend(`roster_profile_status_size_${size}`),
  ]),
);
const durationBySize = new Map(
  teamSizes.map(({ size }) => [
    size,
    new Trend(`roster_profile_ms_size_${size}`, true),
  ]),
);

export const options = {
  summaryTrendStats: ["min", "med", "avg", "p(90)", "p(95)", "p(99)", "max"],
  scenarios: {
    roster_count_profile: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || "5"),
      duration: __ENV.DURATION || "30s",
    },
  },
  thresholds: {
    roster_profile_request_errors: ["rate==0"],
  },
};

export default function () {
  const target = teamSizes[(__ITER + __VU - 1) % teamSizes.length];
  const path = `/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams/${encodeURIComponent(target.teamId)}/roster`;
  const response = http.get(`${baseUrl}${path}`, {
    headers: {
      Cookie: cookie,
      Accept: "text/html",
      Host: __ENV.PUBLIC_HOST || new URL(baseUrl).host,
    },
    redirects: 0,
    tags: { name: "roster_count_profile", roster_size: String(target.size) },
  });

  duration.add(response.timings.duration, { roster_size: String(target.size) });
  durationBySize.get(target.size)?.add(response.timings.duration);
  pageRequests.add(1, { roster_size: String(target.size) });
  statusBySize.get(target.size)?.add(response.status);
  const ok = check(response, {
    [`roster size ${target.size} renders successfully`]: (result) =>
      result.status === 200 && result.body.includes("Elenco atual"),
  });
  if (!ok) {
    console.error(
      `Roster profile read failed; size=${target.size}; status=${response.status}; bytes=${response.body.length}; html=${response.body.includes("<html")}; marker=${response.body.includes("Elenco atual")}; genericError=${response.body.includes("Não foi possível carregar o elenco")}; forbidden=${response.body.includes("Acesso negado")}; login=${response.body.includes("Entrar com Auth0")}; notFound=${response.body.includes("Esta página não existe")}; nextError=${response.body.includes("Application error")}`,
    );
  }
  errors.add(!ok, { roster_size: String(target.size) });
  errorsBySize.get(target.size)?.add(!ok);
  sleep(0.1);
}
