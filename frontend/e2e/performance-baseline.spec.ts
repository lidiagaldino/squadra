import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("link", { name: "Entrar com Auth0" }).click();
  const username = page.getByRole("textbox", { name: "Username or email" });
  const authStep = await Promise.race([
    username
      .waitFor({ state: "visible", timeout: 15_000 })
      .then(() => "credentials"),
    page.waitForURL(/\/dashboard$/u, { timeout: 15_000 }).then(() => "session"),
  ]);
  if (authStep === "credentials") {
    await username.fill("organizer-a@squadra.test");
    await page
      .getByRole("textbox", { name: "Password" })
      .fill("SquadraE2e!2026Alpha");
    await page.getByRole("button", { name: "Sign In" }).click();
  }
  await expect(page).toHaveURL(/\/dashboard$/u);
}

function printK6Summary(output: string, scenario: string) {
  const summary = output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) =>
      /^(?:http_req_duration|http_req_failed|http_reqs|iterations|vus|vus_max|squadra_request_errors|championship_listing_ms|category_listing_ms|team_listing_ms|athlete_search_ms|roster_listing_ms|roster_page_ms|roster_profile_page_requests|roster_profile_request_errors|roster_profile_errors_size_\d+|roster_profile_status_size_\d+|roster_profile_ms_size_\d+|synthetic_athlete_write_ms|synthetic_athlete_write_success|PERF_DIAGNOSTIC)\b/u.test(
        line,
      ),
    );
  expect(summary.length).toBeGreaterThan(0);
  console.info(`[k6 isolated ${scenario} baseline]\n${summary.join("\n")}`);
  return summary;
}

test("isolated k6 baseline covers authenticated reads and one UI write", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const suffix = randomUUID().slice(0, 8);
  const championshipName = `k6 Baseline ${suffix}`;
  const k6Summaries: string[] = [];
  await login(page);
  const profileOnly = process.env.SQUADRA_PERF_PROFILE_ONLY === "true";

  await page.goto("/championships/new");
  await page.getByLabel("Nome do campeonato *").fill(championshipName);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailsPath = await page
    .getByRole("link", { name: "Ver detalhes do campeonato" })
    .getAttribute("href");
  expect(detailsPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/iu);
  const championshipId = (detailsPath as string).split("/").at(-1) as string;

  const categoryName = `Sub-15 ${suffix}`;
  await page.goto(`${detailsPath}/categories/new`);
  await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
  await page.getByLabel("Nome da categoria").fill(categoryName);
  await page.getByLabel("Justificativa *").fill("Cadastro sintético k6 local");
  await page.getByRole("button", { name: "Criar categoria" }).click();
  await expect(
    page.getByText("Categoria criada.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ver categorias" }).click();
  const categoryEditPath = await page
    .locator("li")
    .filter({ hasText: categoryName })
    .getByRole("link", { name: "Editar" })
    .getAttribute("href");
  expect(categoryEditPath).toMatch(/\/categories\/[0-9a-f-]{36}\/edit$/iu);
  const categoryId = (categoryEditPath as string).split("/").at(-2) as string;

  const teamName = `Panteras ${suffix}`;
  await page.goto(`${detailsPath}/teams/new?categoryId=${categoryId}`);
  await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
  await page.getByLabel(/Nome da equipe/u).fill(teamName);
  await page.getByLabel("Justificativa *").fill("Cadastro sintético k6 local");
  await page.getByRole("button", { name: "Criar equipe" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Equipe cadastrada." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ver equipes" }).click();
  const teamPath = await page
    .getByRole("link", { name: teamName, exact: true })
    .getAttribute("href");
  expect(teamPath).toMatch(
    /\/categories\/[0-9a-f-]{36}\/teams\/[0-9a-f-]{36}\/roster$/iu,
  );
  const teamId = (teamPath as string).split("/").at(-2) as string;

  const tempDirectory = await mkdtemp(join(tmpdir(), "squadra-k6-"));
  const cookieFile = join(tempDirectory, "session-cookie");
  try {
    const readCookie = async () => {
      const cookies = await page.context().cookies();
      const pairs = cookies
        .filter((cookie) => /^__session(?:__\d+)?$/u.test(cookie.name))
        .map(({ name, value }) => `${name}=${value}`);
      expect(pairs.length).toBeGreaterThan(0);
      await writeFile(cookieFile, pairs.join("; "), { mode: 0o600 });
    };
    const runK6 = (
      scenario: "reads" | "write" | "roster-profile",
      rosterTeamIds = "",
    ) => {
      let output: string;
      try {
        output = execFileSync(
          "sh",
          [resolve(process.cwd(), "../performance/k6/run-local.sh"), scenario],
          {
            cwd: process.cwd(),
            encoding: "utf8",
            maxBuffer: 2 * 1024 * 1024,
            env: {
              ...process.env,
              SQUADRA_PERF_DISPOSABLE: "true",
              BASE_URL: "http://host.docker.internal:3011",
              PUBLIC_HOST: "127.0.0.1:3011",
              COOKIE_FILE: cookieFile,
              CHAMPIONSHIP_ID: championshipId,
              CATEGORY_ID: categoryId,
              TEAM_ID: teamId,
              ROSTER_TEAM_IDS: rosterTeamIds,
            },
          },
        );
      } catch (error) {
        const result = error as NodeJS.ErrnoException & {
          stdout?: Buffer | string;
          stderr?: Buffer | string;
        };
        output = `${result.stdout?.toString() ?? ""}\n${result.stderr?.toString() ?? ""}`;
        const summary = printK6Summary(output, `${scenario} failed`);
        k6Summaries.push(`[${scenario}]\n${summary.join("\n")}`);
        const readFailures = output
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line.startsWith("Roster profile read failed;"))
          .slice(0, 10);
        const browserDiagnostics = output
          .split("\n")
          .map((line) => line.trim())
          .filter((line) =>
            /(?:level=error|error:|failed to|could not|chromium|browser|process with PID|signal|trace\/breakpoint)/iu.test(
              line,
            ),
          )
          .slice(-20);
        throw new Error(
          `The isolated k6 ${scenario} baseline failed.\n${summary.join("\n")}\n${readFailures.join("\n")}\n${browserDiagnostics.join("\n")}`,
        );
      }
      const summary = printK6Summary(output, scenario);
      k6Summaries.push(`[${scenario}]\n${summary.join("\n")}`);
    };

    await readCookie();
    if (!profileOnly) {
      await page.goto("/auth/logout");
      await login(page);
      await readCookie();
      runK6("reads");
    }

    const profileSizes = [1, 100, 101, 200, 201];
    const profileTeams = profileSizes.map((size) => ({
      size,
      id: randomUUID(),
    }));
    const athleteRows: string[] = [];
    const membershipRows: string[] = [];
    let athleteNumber = 0;
    for (const team of profileTeams) {
      for (let index = 0; index < team.size; index += 1) {
        athleteNumber += 1;
        const athleteId = randomUUID();
        const fullName = `Performance Profile Athlete ${athleteNumber}`;
        athleteRows.push(
          `('${athleteId}', '${championshipId}', '${fullName}', '${fullName.toLowerCase()}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0)`,
        );
        membershipRows.push(
          `('${randomUUID()}', '${championshipId}', '${categoryId}', '${team.id}', '${athleteId}', NULL, CURRENT_TIMESTAMP, NULL, 0)`,
        );
      }
    }
    const teamRows = profileTeams.map(
      ({ id, size }) =>
        `('${id}', '${championshipId}', '${categoryId}', 'Profile Team ${size}', 'profile team ${size}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0)`,
    );
    const profileSql = [
      "BEGIN;",
      "INSERT INTO teams (id, championship_id, category_id, name, canonical_name, created_at, updated_at, version) VALUES",
      `${teamRows.join(",\n")};`,
      "INSERT INTO athletes (id, championship_id, full_name, canonical_name, created_at, updated_at, version) VALUES",
      `${athleteRows.join(",\n")};`,
      "INSERT INTO team_roster_memberships (id, championship_id, category_id, team_id, athlete_id, shirt_number, associated_at, removed_at, version) VALUES",
      `${membershipRows.join(",\n")};`,
      "COMMIT;",
    ].join("\n");
    const composeProject = process.env.SQUADRA_E2E_COMPOSE_PROJECT;
    const composeFile = process.env.SQUADRA_E2E_COMPOSE_FILE;
    expect(composeProject).toMatch(/^squadra-e2e-\d+$/u);
    expect(composeFile).toBeTruthy();
    try {
      execFileSync(
        "docker",
        [
          "compose",
          "--project-name",
          composeProject as string,
          "-f",
          composeFile as string,
          "exec",
          "-T",
          "postgres",
          "psql",
          "--set",
          "ON_ERROR_STOP=1",
          "-U",
          "squadra_e2e",
          "-d",
          "squadra_e2e",
        ],
        {
          cwd: process.cwd(),
          encoding: "utf8",
          input: profileSql,
          maxBuffer: 2 * 1024 * 1024,
        },
      );
    } catch (error) {
      const result = error as NodeJS.ErrnoException & {
        stderr?: Buffer | string;
        status?: number | null;
      };
      const databaseError = result.stderr?.toString().trim().slice(-1000);
      throw new Error(
        `Synthetic roster profile seeding failed (${result.status ?? "unknown"})${databaseError ? `: ${databaseError}` : "."}`,
      );
    }
    const profileTeamIds = [
      `0:${teamId}`,
      ...profileTeams.map(({ id, size }) => `${size}:${id}`),
    ].join(",");
    await page.goto("/auth/logout");
    await login(page);
    await readCookie();
    runK6("roster-profile", profileTeamIds);

    if (!profileOnly) {
      await page.goto("/auth/logout");
      await login(page);
      await readCookie();
      runK6("write");
    }
    console.info(`[k6 combined baseline]\n${k6Summaries.join("\n")}`);
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
});
