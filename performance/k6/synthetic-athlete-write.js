import { check } from "k6";
import { browser } from "k6/browser";
import { Rate, Trend } from "k6/metrics";

const baseUrl = __ENV.BASE_URL;
const championshipId = __ENV.CHAMPIONSHIP_ID;
const cookieText = open(__ENV.COOKIE_FILE).trim();
const writeDuration = new Trend("synthetic_athlete_write_ms", true);
const writeSuccess = new Rate("synthetic_athlete_write_success");

if (!baseUrl || !championshipId || !cookieText) {
  throw new Error(
    "Set the local performance URL, championship ID, and cookie file.",
  );
}

function cookieObjects() {
  const secure = baseUrl.startsWith("https://");
  return cookieText.split(/;\s*/u).map((pair) => {
    const separator = pair.indexOf("=");
    if (separator <= 0) throw new Error("Cookie file has an invalid pair.");
    return {
      name: pair.slice(0, separator),
      value: pair.slice(separator + 1),
      url: baseUrl,
      path: "/",
      httpOnly: true,
      secure,
      sameSite: "Lax",
    };
  });
}

export const options = {
  summaryTrendStats: ["min", "med", "avg", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: { synthetic_athlete_write_success: ["rate==1"] },
  scenarios: {
    one_synthetic_write: {
      executor: "shared-iterations",
      vus: 1,
      iterations: 1,
      options: { browser: { type: "chromium" } },
    },
  },
};

export default async function () {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await context.addCookies(cookieObjects());
    await page.goto(
      `${baseUrl}/championships/${encodeURIComponent(championshipId)}/athletes/new`,
    );
    const syntheticName = `Performance Athlete ${Date.now()}`;
    await page.getByLabel("Nome completo").fill(syntheticName);
    await page
      .getByLabel("Justificativa *")
      .fill("Medição sintética de desempenho");

    const submitButton = page.getByRole("button", { name: "Cadastrar atleta" });
    const enabled = await submitButton.isEnabled();
    const nameCount = await page.locator("#athlete-name-count").textContent();
    const justificationCount = await page
      .locator("#athlete-justification-count")
      .textContent();
    const alerts = await page.getByRole("alert").count();
    console.log(
      `PERF_DIAGNOSTIC submit_enabled=${enabled}; name_count_valid=${Boolean(nameCount && /\/ 120/u.test(nameCount))}; justification_count_valid=${Boolean(justificationCount && /\/ 500/u.test(justificationCount))}; alerts=${alerts}`,
    );
    if (!enabled) {
      throw new Error("The synthetic athlete form did not enable submission.");
    }

    const startedAt = Date.now();
    await submitButton.click();
    const registrationLink = page.getByRole("link", { name: "Ver cadastro" });
    await registrationLink.waitFor();
    await Promise.all([
      page.waitForURL(/\/athletes\/[0-9a-f-]{36}(?:[?#]|$)/iu),
      registrationLink.click(),
    ]);
    await page.getByText("Cadastro no campeonato", { exact: true }).waitFor();
    writeDuration.add(Date.now() - startedAt);

    const successful = check(page, {
      "synthetic athlete was created through the application UI": () =>
        /\/athletes\/[0-9a-f-]{36}(?:[?#]|$)/iu.test(page.url()),
    });
    writeSuccess.add(successful);
  } catch (error) {
    writeSuccess.add(false);
    throw error;
  } finally {
    await context.close();
  }
}
