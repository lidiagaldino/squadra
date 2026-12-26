import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const organizerA = {
  email: "organizer-a@squadra.test",
  password: "SquadraE2e!2026Alpha",
};
const organizerB = {
  email: "organizer-b@squadra.test",
  password: "SquadraE2e!2026Beta",
};
const mailpitUrl = `http://127.0.0.1:${process.env.SQUADRA_E2E_MAILPIT_PORT ?? "8025"}`;

async function login(page: Page, credentials = organizerA) {
  await page.goto("/login");
  await page.getByRole("link", { name: "Entrar com Auth0" }).click();
  const username = page.locator("#username");
  const authenticationStep = await Promise.race([
    username
      .waitFor({ state: "visible", timeout: 15_000 })
      .then(() => "credentials" as const),
    page
      .waitForURL(/\/dashboard$/u, { timeout: 15_000 })
      .then(() => "session" as const),
  ]);
  if (authenticationStep === "credentials") {
    await username.fill(credentials.email);
    await page.locator("#password").fill(credentials.password);
    await page.locator("#kc-login").click();
  }
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Meus campeonatos" }).first(),
  ).toBeVisible();
}

async function checkA11y(page: Page, context: string) {
  await expect(page).toHaveTitle("Squadra | Campeonatos de futebol feminino");
  const analyze = () =>
    new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
  const result = await analyze().catch(async (error: unknown) => {
    if (
      !(error instanceof Error) ||
      !error.message.includes("Execution context was destroyed")
    ) {
      throw error;
    }
    await page.waitForLoadState("domcontentloaded");
    return analyze();
  });

  expect(
    result.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      nodes: nodes.map(({ target, html, failureSummary, any }) => ({
        target,
        html,
        failureSummary,
        checks: any.map(({ message, data }) => ({ message, data })),
      })),
    })),
    `Acessibilidade: ${context}`,
  ).toEqual([]);
}

async function tabUntilFocused(
  page: Page,
  target: import("@playwright/test").Locator,
) {
  for (let count = 0; count < 80; count += 1) {
    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error("Keyboard focus did not reach the expected control.");
}

function controlDisposableService(...args: string[]) {
  const project = process.env.SQUADRA_E2E_COMPOSE_PROJECT;
  const composeFile = process.env.SQUADRA_E2E_COMPOSE_FILE;
  if (process.env.SQUADRA_E2E !== "true" || !project || !composeFile) {
    throw new Error(
      "Service controls are available only in the disposable E2E environment.",
    );
  }
  const command = [
    "compose",
    "--project-name",
    project,
    "-f",
    composeFile,
    ...args,
  ];
  if (args[0] === "logs") {
    return execFileSync("docker", command, {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
  }
  execFileSync("docker", command, { stdio: "inherit" });
  return "";
}

type ExportedSpan = {
  serviceName: string;
  traceId: string;
  spanId: string;
  parentSpanId: string;
  name: string;
  kind: string;
  status: string;
  startTime: string;
  endTime: string;
};

function parseCollectorSpans(output: string): ExportedSpan[] {
  const spans: ExportedSpan[] = [];
  let serviceName = "";
  let current: Partial<ExportedSpan> | undefined;

  for (const rawLine of output.split("\n")) {
    const line = rawLine.replace(/^.*?\|\s?/u, "");
    const resource = /-> service\.name: Str\(([^)]+)\)/u.exec(line);
    if (resource) serviceName = resource[1];

    if (/^Span #\d+/u.test(line.trim())) {
      if (
        current?.serviceName &&
        current.traceId &&
        current.spanId &&
        current.parentSpanId !== undefined &&
        current.name &&
        current.kind
      ) {
        spans.push(current as ExportedSpan);
      }
      current = { serviceName };
    }

    if (!current) continue;
    const fields: Array<[keyof ExportedSpan, RegExp]> = [
      ["traceId", /^Trace ID\s*:\s*(.*)$/u],
      ["parentSpanId", /^Parent ID\s*:\s*(.*)$/u],
      ["spanId", /^ID\s*:\s*(.*)$/u],
      ["name", /^Name\s*:\s*(.*)$/u],
      ["kind", /^Kind\s*:\s*(.*)$/u],
      ["status", /^Status code\s*:\s*(.*)$/u],
      ["startTime", /^Start time\s*:\s*(.*)$/u],
      ["endTime", /^End time\s*:\s*(.*)$/u],
    ];
    for (const [field, pattern] of fields) {
      const match = pattern.exec(line.trim());
      if (match) current[field] = match[1].trim();
    }
  }

  if (
    current?.serviceName &&
    current.traceId &&
    current.spanId &&
    current.parentSpanId !== undefined &&
    current.name &&
    current.kind
  ) {
    spans.push(current as ExportedSpan);
  }
  return spans;
}

function findDistributedTrace(
  spans: ExportedSpan[],
  expectedWebRoute?: string,
) {
  const bySpanId = new Map(
    spans.map((span) => [`${span.traceId}:${span.spanId}`, span]),
  );

  for (const apiSpan of spans.filter(
    (span) => span.serviceName === "squadra-api" && span.kind === "Server",
  )) {
    const ancestors: ExportedSpan[] = [];
    let parentSpanId = apiSpan.parentSpanId;
    for (let depth = 0; parentSpanId && depth < 32; depth += 1) {
      const parent = bySpanId.get(`${apiSpan.traceId}:${parentSpanId}`);
      if (!parent) break;
      ancestors.push(parent);
      parentSpanId = parent.parentSpanId;
    }
    const webClientSpan = ancestors.find(
      (span) => span.serviceName === "squadra-web" && span.kind === "Client",
    );
    const webRouteSpan = ancestors.find(
      (span) =>
        span.serviceName === "squadra-web" &&
        span.kind === "Internal" &&
        span.name.startsWith("render route (app) "),
    );
    if (!webClientSpan || !webRouteSpan) continue;
    if (
      expectedWebRoute &&
      webRouteSpan.name !== `render route (app) ${expectedWebRoute}`
    ) {
      continue;
    }

    const databaseSpan = spans.find((span) => {
      if (
        span.traceId !== apiSpan.traceId ||
        span.serviceName !== "squadra-api" ||
        span.kind !== "Client"
      ) {
        return false;
      }
      let current = span;
      for (let depth = 0; current.parentSpanId && depth < 32; depth += 1) {
        const parent = bySpanId.get(
          `${current.traceId}:${current.parentSpanId}`,
        );
        if (!parent) return false;
        if (parent.spanId === apiSpan.spanId) return true;
        current = parent;
      }
      return false;
    });

    if (databaseSpan)
      return {
        traceId: apiSpan.traceId,
        webRouteSpan,
        webClientSpan,
        apiSpan,
        databaseSpan,
      };
  }
  return null;
}

function createInvitationFixture({
  championshipId,
  invitationId,
  ownerUserId,
  recipientUserId,
}: {
  championshipId: string;
  invitationId: string;
  ownerUserId: string;
  recipientUserId: string;
}) {
  const ids = [championshipId, invitationId, ownerUserId, recipientUserId];
  if (ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) {
    throw new Error("The disposable invitation fixture requires UUID values.");
  }
  const sql = `INSERT INTO championship_invitations (id, championship_id, invited_by_user_id, recipient_user_id, status, created_at, expires_at) VALUES ('${invitationId}'::uuid, '${championshipId}'::uuid, '${ownerUserId}'::uuid, '${recipientUserId}'::uuid, 'PENDING', now(), now() + INTERVAL '168 hours')`;
  controlDisposableService(
    "exec",
    "-T",
    "postgres",
    "psql",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "squadra_e2e",
    "-d",
    "squadra_e2e",
    "-c",
    sql,
  );
}

async function registerOrganizer(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByRole("link", { name: "Criar conta gratuita" }).click();
  await page.getByRole("link", { name: /Register|Registrar/i }).click();
  await page.locator("#username").fill(email);
  await page.locator("#firstName").fill("E2E");
  await page.locator("#lastName").fill("Owner");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#password-confirm").fill(password);
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function openAccountAndReadIdentifier(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const details = page.locator(
    width < 1024 ? "header details.user-menu" : "aside details.user-menu",
  );
  await expect(details.locator('button[data-hydrated="true"]')).toHaveCount(1);
  await details.locator("summary").click();
  const identifier = (
    await details.locator("fieldset code").textContent()
  )?.trim();
  expect(identifier).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i);
  return { details, identifier: identifier as string };
}

async function expectNoHorizontalOverflow(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(
    dimensions.scrollWidth,
    `horizontal overflow at ${width}px`,
  ).toBeLessThanOrEqual(dimensions.clientWidth);
}

test("public landing, login entry, keyboard access and unauthenticated routes", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("link", { name: "Começar agora" })).toBeVisible();
  await checkA11y(page, "landing page");

  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toHaveAccessibleName("Squadra");
  for (let tab = 0; tab < 4; tab += 1) {
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", {
      name: "Entre na sua conta ou crie um novo perfil",
    }),
  ).toBeVisible();
  await checkA11y(page, "authentication entry page");

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("registration and password recovery use the disposable OIDC provider", async ({
  browser,
  page,
  request,
}) => {
  const email = `e2e-${Date.now()}@squadra.test`;
  const password = "SquadraE2e!2026New";

  await page.goto("/login");
  await page.getByRole("link", { name: "Criar conta gratuita" }).click();
  await page.getByRole("link", { name: /Register|Registrar/i }).click();
  await page.locator("#username").fill(email);
  await page.locator("#firstName").fill("E2E");
  await page.locator("#lastName").fill("Organizer");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#password-confirm").fill(password);
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Meus campeonatos" }).first(),
  ).toBeVisible();

  await page.goto("/auth/logout");
  await page.goto("/login");
  await page.getByRole("link", { name: "Esqueci minha senha" }).click();
  await page
    .getByRole("link", { name: /Forgot Password|Esqueceu a senha/i })
    .click();
  await page.locator("#username").fill(email);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(
    page.getByText(
      "You should receive an email shortly with further instructions.",
    ),
  ).toBeVisible();

  const messagesResponse = await request.get(
    `${mailpitUrl}/api/v1/messages?limit=20`,
  );
  expect(messagesResponse.ok()).toBeTruthy();
  const messages = (await messagesResponse.json()) as {
    messages?: Array<{ ID?: string; Subject?: string }>;
  };
  const recoveryMessage = messages.messages?.find(({ Subject }) =>
    /password|senha/i.test(Subject ?? ""),
  );
  expect(recoveryMessage?.ID).toBeTruthy();

  const messageResponse = await request.get(
    `${mailpitUrl}/api/v1/message/${recoveryMessage?.ID}`,
  );
  const message = (await messageResponse.json()) as {
    HTML?: string;
    Text?: string;
  };
  const resetUrl = `${message.Text ?? ""}\n${message.HTML ?? ""}`
    .match(
      /https?:\/\/localhost(?::\d+)?\/realms\/squadra-e2e\/login-actions\/action-token\?[^\s<>"']+/,
    )?.[0]
    ?.replaceAll("&amp;", "&");
  expect(resetUrl).toBeTruthy();
  await page.goto(resetUrl as string);
  await page.locator("#password-new").fill("SquadraE2e!2026Reset");
  await page.locator("#password-confirm").fill("SquadraE2e!2026Reset");
  await page.getByRole("button", { name: "Submit" }).click();
  const loginContext = await browser.newContext();
  const loginPage = await loginContext.newPage();
  await loginPage.goto("/login");
  await loginPage.getByRole("link", { name: "Entrar com Auth0" }).click();
  await loginPage.locator("#username").fill(email);
  await loginPage.locator("#password").fill("SquadraE2e!2026Reset");
  await loginPage.locator("#kc-login").click();
  await expect(loginPage).toHaveURL(/\/dashboard$/);
  await loginContext.close();
});

test("authenticated championship lifecycle, authorization, isolation and conflict recovery", async ({
  browser,
  page,
}) => {
  const directBackendRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      directBackendRequests.push(request.url());
    }
  });

  await login(page);
  const sessionCookies = await page.context().cookies();
  const authSessionCookies = sessionCookies.filter((cookie) =>
    /^__session(?:__\d+)?$/.test(cookie.name),
  );
  expect(authSessionCookies.length).toBeGreaterThan(0);
  expect(authSessionCookies.every((cookie) => cookie.httpOnly)).toBeTruthy();
  const dashboardResponse = await page.goto("/dashboard");
  const requestHeaders = await dashboardResponse?.request().allHeaders();
  expect(requestHeaders).toBeDefined();
  const cookieHeader = requestHeaders?.cookie ?? "";
  const sessionCookiePairs = cookieHeader
    .split(/;\s*/)
    .filter((cookie) => /^__session(?:__\d+)?=/.test(cookie));
  const sessionCookieHeaderBytes = Buffer.byteLength(
    sessionCookiePairs.join("; "),
  );
  const totalRequestHeaderBytes = Object.entries(requestHeaders ?? {}).reduce(
    (total, [name, value]) =>
      total + Buffer.byteLength(`${name}: ${value}\r\n`),
    0,
  );
  test.info().annotations.push({
    type: "disposable-oidc-header-metrics",
    description: `sessionCookieChunks=${sessionCookiePairs.length}; sessionCookieHeaderBytes=${sessionCookieHeaderBytes}; totalRequestHeaderBytes=${totalRequestHeaderBytes}`,
  });
  console.info(
    `[session-metrics: disposable OIDC] chunks=${sessionCookiePairs.length}; cookieHeaderBytes=${sessionCookieHeaderBytes}; totalRequestHeaderBytes=${totalRequestHeaderBytes}`,
  );
  expect(sessionCookiePairs.length).toBeGreaterThan(0);
  await expect(
    page.getByRole("heading", { name: "Meus campeonatos" }).first(),
  ).toBeVisible();
  const bffChecks = await page.evaluate(async () => {
    const paths = [
      "/api/v1/championships?limit=1",
      "/api/v1/me/invitations?limit=1",
    ];
    const responses = await Promise.all(
      paths.map(async (path) => {
        const response = await fetch(path, {
          credentials: "same-origin",
          cache: "no-store",
        });
        const body = await response.text();
        return {
          path,
          status: response.status,
          cacheControl: response.headers.get("cache-control"),
          contentType: (response.headers.get("content-type") ?? "")
            .split(";", 1)[0]
            .trim()
            .toLowerCase(),
          exposesToken:
            /eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/.test(body),
        };
      }),
    );
    return responses;
  });
  expect(bffChecks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        path: "/api/v1/championships?limit=1",
        status: 200,
        cacheControl: "no-store",
        contentType: "application/json",
        exposesToken: false,
      }),
      expect.objectContaining({
        path: "/api/v1/me/invitations?limit=1",
        status: 200,
        cacheControl: "no-store",
        contentType: "application/json",
        exposesToken: false,
      }),
    ]),
  );
  const accessTokenEndpoint = await page.evaluate(async () => {
    const response = await fetch("/auth/access-token");
    return { status: response.status, body: await response.text() };
  });
  expect(accessTokenEndpoint.status).not.toBe(200);
  expect(accessTokenEndpoint.body).not.toMatch(
    /eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/,
  );

  await checkA11y(page, "empty authenticated dashboard");
  await expect(page.getByText("Você ainda não tem campeonatos")).toBeVisible();

  await page.goto("/championships/new");
  await checkA11y(page, "championship creation form");
  const nameInput = page.getByLabel("Nome do campeonato *");
  const descriptionInput = page.getByLabel("Descrição (opcional)");
  const startDateInput = page.getByLabel("Data inicial (opcional)");
  const endDateInput = page.getByLabel("Data final (opcional)");
  const locationInput = page.getByLabel("Local (opcional)");
  const timeZoneInput = page.getByLabel("Fuso horário *");
  const createButton = page.getByRole("button", { name: "Criar campeonato" });
  await tabUntilFocused(page, nameInput);
  await tabUntilFocused(page, descriptionInput);
  await tabUntilFocused(page, startDateInput);
  await tabUntilFocused(page, endDateInput);
  await tabUntilFocused(page, locationInput);
  await tabUntilFocused(page, timeZoneInput);
  await tabUntilFocused(page, createButton);
  const championshipName = `E2E Cup ${Date.now()}`;
  await nameInput.fill(championshipName);
  await startDateInput.fill("2026-06-01");
  await createButton.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#championship-start-date-error")).toBeVisible();
  await expect(page.locator("#championship-start-date-error")).toHaveText(
    "Informe as duas datas ou deixe ambas em branco.",
  );
  await expect(page.locator("#championship-end-date-error")).toHaveText(
    "Informe as duas datas ou deixe ambas em branco.",
  );
  await startDateInput.fill("");
  await page.route("**/championships/new", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await route.continue();
  });
  await createButton.focus();
  await page.keyboard.press("Enter");
  const pendingCreateButton = page.locator("form button[type=submit]");
  await expect(pendingCreateButton).toBeDisabled();
  await expect(pendingCreateButton).toContainText("Salvando…");
  await expect(
    page.getByRole("heading", { name: championshipName }),
  ).toBeVisible();
  await expect(page.getByText("Rascunho", { exact: true })).toBeVisible();
  await expect(page.getByText("Privado", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Ver detalhes do campeonato" }).click();
  await expect(
    page.getByRole("heading", { name: championshipName }),
  ).toBeVisible();
  await expect(page.getByText("Nenhuma descrição informada.")).toBeVisible();
  await checkA11y(page, "championship details");

  const detailUrl = page.url();
  const contextB = await browser.newContext();
  const organizerBPage = await contextB.newPage();
  await login(organizerBPage, organizerB);
  await expect(
    organizerBPage.getByText("Você ainda não tem campeonatos"),
  ).toBeVisible();
  await organizerBPage.goto(detailUrl);
  await expect(organizerBPage).toHaveURL(/\/championships\/[^/]+$/);
  await expect(
    organizerBPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await contextB.close();

  await page.goto(`${detailUrl}/edit`);
  await page.route("**/edit", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await route.continue();
  });
  for (const width of [360, 390, 720, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(page, width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await checkA11y(page, "championship edit form");
  const originalValue = await page
    .getByLabel("Nome do campeonato *")
    .inputValue();
  const concurrentPage = await page.context().newPage();
  await concurrentPage.goto(`${detailUrl}/edit`);
  await expect(concurrentPage.getByLabel("Nome do campeonato *")).toHaveValue(
    originalValue,
  );

  await page
    .getByLabel("Nome do campeonato *")
    .fill(`${championshipName} Updated`);
  const saveButton = page.locator("form button[type=submit]");
  await saveButton.click();
  await expect(saveButton).toBeDisabled();
  await expect(saveButton).toContainText("Salvando…");
  await expect(page.getByRole("heading", { name: /Updated$/ })).toBeVisible();

  await concurrentPage
    .getByLabel("Nome do campeonato *")
    .fill("Stale overwrite");
  const staleSaveButton = concurrentPage.getByRole("button", {
    name: "Salvar alterações",
  });
  await staleSaveButton.focus();
  await concurrentPage.keyboard.press("Enter");
  await expect(
    concurrentPage
      .locator('[role="alert"][data-slot="alert"]')
      .filter({ hasText: "Outra alteração foi salva" }),
  ).toBeVisible();
  await expect(concurrentPage.getByLabel("Nome do campeonato *")).toHaveValue(
    "Stale overwrite",
  );
  await concurrentPage.goto(detailUrl);
  await expect(
    concurrentPage.getByRole("heading", {
      name: `${championshipName} Updated`,
    }),
  ).toBeVisible();
  await concurrentPage.close();

  await page.goto("/dashboard");
  await expect(
    page.getByRole("link", {
      name: `Ver detalhes: ${championshipName} Updated`,
    }),
  ).toBeVisible();
  await expect(directBackendRequests).toEqual([]);

  const secondSession = await browser.newContext();
  const secondSessionPage = await secondSession.newPage();
  await login(secondSessionPage);
  await expect(
    secondSessionPage.getByRole("link", {
      name: `Ver detalhes: ${championshipName} Updated`,
    }),
  ).toBeVisible();
  await secondSession.close();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("navigation", { name: "Navegação móvel" }),
  ).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();

  const mobileUserMenu = page.locator("header details summary");
  await mobileUserMenu.focus();
  await page.keyboard.press("Enter");
  const copyIdentifier = page.getByRole("button", {
    name: "Copiar identificador",
  });
  await page.keyboard.press("Tab");
  await expect(copyIdentifier).toBeFocused();
  const logoutLink = page.getByRole("link", { name: "Sair da conta" });
  await expect(logoutLink).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(logoutLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/($|login)/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("category administration uses championship permissions and real backend data", async ({
  browser,
  page,
}, testInfo) => {
  const ownerEmail = `i033-owner-${Date.now()}@squadra.test`;
  const ownerPassword = "SquadraE2e!2026CategoryOwner";
  const recipientEmail = `i033-recipient-${Date.now()}@squadra.test`;
  const recipientPassword = "SquadraE2e!2026CategoryRecipient";
  const ownerDirectBackendRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      ownerDirectBackendRequests.push(request.url());
    }
  });

  await registerOrganizer(page, ownerEmail, ownerPassword);
  const { details: ownerMenu, identifier: ownerUserId } =
    await openAccountAndReadIdentifier(page, 1440);
  await ownerMenu.locator("summary").click();
  await page.goto("/championships/new");
  const championshipName = `I03.3 Categories ${Date.now()}`;
  await page.getByLabel("Nome do campeonato *").fill(championshipName);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailLink = page.getByRole("link", {
    name: "Ver detalhes do campeonato",
  });
  const detailPath = await detailLink.getAttribute("href");
  expect(detailPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
  const categoriesPath = `${detailPath}/categories`;

  await page.goto(categoriesPath);
  await expect(
    page.getByRole("heading", {
      name: "Este campeonato ainda não tem categorias",
    }),
  ).toBeVisible();
  await checkA11y(page, "I03.3 empty categories state");
  await page.getByRole("link", { name: "Criar categoria" }).click();
  const name = page.getByLabel("Nome da categoria");
  const reason = page.getByLabel("Justificativa *");
  await name.fill("x");
  await expect(
    page.getByText("O nome deve ter de 2 a 60 caracteres após a normalização."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Criar categoria" }),
  ).toBeDisabled();
  await name.fill("  Sub   15  ");
  await reason.fill("Criar categorias para o campeonato");
  await checkA11y(page, "I03.3 category create form");
  const createCategoryButton = page.getByRole("button", {
    name: "Criar categoria",
  });
  await mkdir(join(testInfo.outputDir, "i03.3"), { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(testInfo.outputDir, "i03.3", `category-create-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseCategoryCreate: (() => void) | undefined;
  let confirmCategoryCreateIntercept: (() => void) | undefined;
  const categoryCreateIntercepted = new Promise<void>((resolve) => {
    confirmCategoryCreateIntercept = resolve;
  });
  const holdCategoryCreate = new Promise<void>((resolve) => {
    releaseCategoryCreate = resolve;
  });
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname.endsWith("/categories/new")
    ) {
      confirmCategoryCreateIntercept?.();
      await holdCategoryCreate;
    }
    await route.continue();
  });
  await tabUntilFocused(page, reason);
  await tabUntilFocused(page, createCategoryButton);
  await page.keyboard.press("Enter");
  await categoryCreateIntercepted;
  await expect(page.getByRole("button", { name: "Salvando…" })).toBeDisabled();
  releaseCategoryCreate?.();
  await expect(
    page.getByText("Categoria criada.", { exact: true }),
  ).toBeVisible();
  await page.unrouteAll({ behavior: "wait" });
  await page.getByRole("link", { name: "Ver categorias" }).click();
  await expect(page.getByRole("heading", { name: "Sub 15" })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Lista de categorias" })
      .getByText("0 equipes", { exact: true })
      .first(),
  ).toBeVisible();

  await mkdir(join(testInfo.outputDir, "i03.3"), { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(testInfo.outputDir, "i03.3", `categories-owner-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkA11y(page, "I03.3 populated categories desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await checkA11y(page, "I03.3 populated categories mobile");
  const search = page.getByRole("searchbox", { name: "Buscar categorias" });
  await tabUntilFocused(page, search);
  await search.fill("sub");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL(/\?q=sub$/i);
  await expect(page.getByRole("heading", { name: "Sub 15" })).toBeVisible();
  await search.fill("😀".repeat(101));
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(
    page.getByText("A busca deve ter de 1 a 100 caracteres.", { exact: true }),
  ).toBeVisible();

  await page.goto(categoriesPath);
  await page.getByRole("link", { name: "Nova categoria" }).click();
  await page.getByLabel("Nome da categoria").fill("Sub 15");
  await page.getByLabel("Justificativa *").fill("Verificar unicidade");
  await page.getByRole("button", { name: "Criar categoria" }).click();
  await expect(
    page.getByText("Já existe uma categoria com esse nome neste campeonato.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Nome da categoria")).toHaveValue("Sub 15");

  await page.goto(categoriesPath);
  const categoryRow = page.locator("li").filter({ hasText: "Sub 15" });
  await categoryRow.getByRole("link", { name: "Editar" }).click();
  await expect(page).toHaveURL(/\/categories\/[0-9a-f-]{36}\/edit$/i);
  const editPath = page.url();
  await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
  const staleContext = await browser.newContext();
  await staleContext.addCookies(await page.context().cookies());
  const stalePage = await staleContext.newPage();
  await stalePage.goto(editPath);
  await expect(stalePage.locator("form")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
  await expect(stalePage.getByLabel("Nome da categoria")).toHaveValue("Sub 15");
  const staleVersion = await stalePage
    .locator('input[name="version"]')
    .inputValue();
  await checkA11y(page, "I03.3 category edit form");
  await page.getByLabel("Nome da categoria").fill("Sub 15 Atualizada");
  await page.getByLabel(/Justificativa/).fill("Atualizar nome");
  await expect(page.getByLabel("Nome da categoria")).toHaveValue(
    "Sub 15 Atualizada",
  );
  await expect(page.getByLabel(/Justificativa/)).toHaveValue("Atualizar nome");
  await page.getByRole("button", { name: "Salvar categoria" }).click();
  await expect(
    page.getByText("Categoria atualizada.", { exact: true }),
  ).toBeVisible();
  const currentVersionInput = page.locator('input[name="version"]');
  await expect
    .poll(async () => Number(await currentVersionInput.inputValue()))
    .toBeGreaterThan(Number(staleVersion));
  await expect(stalePage.locator('input[name="version"]')).toHaveValue(
    staleVersion,
  );
  await stalePage.getByLabel("Nome da categoria").fill("Sub 15 Sobrescrita");
  await stalePage
    .getByLabel(/Justificativa/)
    .fill("Rever alteração concorrente");
  await expect(stalePage.getByLabel(/Justificativa/)).toHaveValue(
    "Rever alteração concorrente",
  );
  await stalePage.getByRole("button", { name: "Salvar categoria" }).click();
  await expect(
    stalePage.getByText(/A categoria foi alterada por outra pessoa/),
  ).toBeVisible();
  await expect(
    stalePage.getByRole("button", {
      name: "Manter minha edição e usar a versão atual",
    }),
  ).toBeVisible();
  await stalePage
    .getByRole("button", { name: "Manter minha edição e usar a versão atual" })
    .click();
  await expect(
    stalePage.getByText(/Nada foi reenviado automaticamente/),
  ).toBeVisible();
  await stalePage.getByRole("button", { name: "Salvar categoria" }).click();
  await expect(
    stalePage.getByText("Categoria atualizada.", { exact: true }),
  ).toBeVisible();
  await staleContext.close();

  await page.goto(categoriesPath);
  await page.getByRole("button", { name: "Remover" }).click();
  const removalDialog = page.getByRole("dialog", {
    name: "Remover categoria?",
  });
  await expect(removalDialog).toBeVisible();
  await checkA11y(page, "I03.3 category removal dialog");
  await page.setViewportSize({ width: 360, height: 800 });
  await expectNoHorizontalOverflow(page, 360);
  await page.screenshot({
    path: join(testInfo.outputDir, "i03.3", "category-removal-360.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({
    path: join(testInfo.outputDir, "i03.3", "category-removal-1440.png"),
    fullPage: true,
  });
  await removalDialog
    .getByLabel("Justificativa *")
    .fill("Encerrar categoria sem dependências");
  await expect(removalDialog.getByLabel("Justificativa *")).toHaveValue(
    "Encerrar categoria sem dependências",
  );
  const confirmRemoval = removalDialog.getByRole("button", {
    name: "Confirmar remoção",
  });
  await tabUntilFocused(page, confirmRemoval);
  await page.keyboard.press("Enter");
  await expect(removalDialog.getByRole("status")).toHaveText(
    "Categoria removida permanentemente.",
  );
  await removalDialog.getByRole("button", { name: "Fechar" }).click();
  await expect(
    page.getByText("Sub 15 Sobrescrita", { exact: true }),
  ).toHaveCount(0);

  const recipientContext = await browser.newContext();
  const recipientPage = await recipientContext.newPage();
  const recipientDirectBackendRequests: string[] = [];
  recipientPage.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      recipientDirectBackendRequests.push(request.url());
    }
  });
  await registerOrganizer(recipientPage, recipientEmail, recipientPassword);
  const { details: recipientMenu, identifier: recipientUserId } =
    await openAccountAndReadIdentifier(recipientPage, 390);
  await recipientMenu.locator("summary").click();
  await page.goto(`${detailPath}/collaborators/invite`);
  await page.getByLabel("Identificador Squadra *").fill(recipientUserId);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(
    page.getByText("Convite enviado", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Voltar para organizadoras" }).click();
  await expect(page).toHaveURL(`${detailPath}/collaborators`);

  await recipientPage.goto("/auth/logout");
  await login(recipientPage, {
    email: recipientEmail,
    password: recipientPassword,
  });
  await expect(recipientPage.getByText(championshipName)).toBeVisible();
  await recipientPage.getByRole("link", { name: "Ver convite" }).click();
  const acceptInvitation = recipientPage.getByRole("button", {
    name: "Aceitar convite",
  });
  await expect(acceptInvitation).toHaveAttribute("data-hydrated", "true");
  await acceptInvitation.click();
  await expect(
    recipientPage.getByText("Convite aceito", { exact: true }),
  ).toBeVisible();
  await recipientPage.getByRole("link", { name: "Acessar campeonato" }).click();
  await recipientPage.getByRole("link", { name: "Categorias" }).click();
  await expect(
    recipientPage.getByRole("heading", {
      name: "Este campeonato ainda não tem categorias",
    }),
  ).toBeVisible();
  await expect(
    recipientPage.getByRole("link", { name: "Nova categoria" }),
  ).toHaveCount(0);
  await recipientPage.goto(`${categoriesPath}/new`);
  await expect(
    recipientPage.getByText("Acesso somente para leitura", { exact: true }),
  ).toBeVisible();

  await page.reload();
  const recipientCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: recipientUserId });
  await recipientCard.getByRole("link", { name: "Editar permissões" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/collaborators/${recipientUserId}/permissions$`),
  );
  await page.getByRole("checkbox", { name: /Gerenciar categorias/ }).check();
  await page
    .getByLabel("Justificativa *")
    .fill("Colaboração na gestão de categorias");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await checkA11y(page, "I03.3 category permission editor");
  await expect(
    page.getByText("Permissões atualizadas.", { exact: true }),
  ).toBeVisible();
  await mkdir(join(testInfo.outputDir, "i03.3"), { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(
        testInfo.outputDir,
        "i03.3",
        `category-permission-${width}.png`,
      ),
      fullPage: true,
    });
  }

  await recipientPage.goto(categoriesPath);
  await expect(
    recipientPage.getByRole("link", { name: "Nova categoria" }),
  ).toBeVisible();
  await recipientPage.getByRole("link", { name: "Nova categoria" }).click();
  await recipientPage.getByLabel("Nome da categoria").fill("Sub 13");
  await recipientPage
    .getByLabel("Justificativa *")
    .fill("Cadastro pela colaboradora autorizada");
  await recipientPage.getByRole("button", { name: "Criar categoria" }).click();
  await expect(
    recipientPage.getByText("Categoria criada.", { exact: true }),
  ).toBeVisible();
  await page.goto(`${detailPath}/collaborators/${recipientUserId}/permissions`);
  await page.getByRole("checkbox", { name: /Gerenciar categorias/ }).uncheck();
  await page
    .getByLabel("Justificativa *")
    .fill("Revogar acesso à gestão de categorias");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    page.getByText("Permissões atualizadas.", { exact: true }),
  ).toBeVisible();
  await recipientPage.goto(`${categoriesPath}/new`);
  await expect(
    recipientPage.getByText("Acesso somente para leitura", { exact: true }),
  ).toBeVisible();
  await expect(
    recipientPage.getByRole("button", { name: "Criar categoria" }),
  ).toHaveCount(0);

  const outsiderContext = await browser.newContext();
  const outsiderPage = await outsiderContext.newPage();
  await login(outsiderPage, organizerB);
  await outsiderPage.goto(categoriesPath);
  await expect(
    outsiderPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await outsiderContext.close();
  await expect(ownerUserId).toMatch(/^[0-9a-f-]{36}$/i);
  expect(ownerDirectBackendRequests).toEqual([]);
  expect(recipientDirectBackendRequests).toEqual([]);
  await recipientContext.close();
});

test("recipient accepts a read-only invitation and cannot cross championship boundaries", async ({
  browser,
  page,
}, testInfo) => {
  const ownerEmail = `i024-owner-${Date.now()}@squadra.test`;
  const ownerPassword = "SquadraE2e!2026Owner";
  await registerOrganizer(page, ownerEmail, ownerPassword);
  const { details: ownerMenu, identifier: ownerUserId } =
    await openAccountAndReadIdentifier(page, 1440);
  await ownerMenu.locator("summary").click();

  await page.goto("/championships/new");
  const championshipName = `I02.4 Invitation ${Date.now()}`;
  await page.getByLabel("Nome do campeonato *").fill(championshipName);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailLink = page.getByRole("link", {
    name: "Ver detalhes do campeonato",
  });
  const detailPath = await detailLink.getAttribute("href");
  expect(detailPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
  const championshipId = (detailPath as string).split("/").at(-1) as string;

  await page.goto("/auth/logout");
  const recipientContext = await browser.newContext();
  const recipientPage = await recipientContext.newPage();
  const directApiRequests: string[] = [];
  recipientPage.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      directApiRequests.push(request.url());
    }
  });
  await login(recipientPage, organizerA);
  const recipientMenu = await openAccountAndReadIdentifier(recipientPage, 1280);
  const recipientUserId = recipientMenu.identifier;
  await recipientMenu.details.locator("summary").click();

  const invitationId = randomUUID();
  createInvitationFixture({
    championshipId,
    invitationId,
    ownerUserId,
    recipientUserId,
  });

  await mkdir(join(testInfo.outputDir, "i02.4"), { recursive: true });
  await recipientPage.goto("/dashboard");
  await expect(
    recipientPage.getByRole("heading", { name: "Convites recebidos" }),
  ).toBeVisible();
  await expect(recipientPage.getByText(championshipName)).toBeVisible();
  await expect(
    recipientPage.getByText("Acesso inicial: somente visualização"),
  ).toBeVisible();
  await checkA11y(recipientPage, "dashboard with received invitation");

  for (const width of [360, 390, 768, 1024, 1440]) {
    await recipientPage.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(recipientPage, width);
    await recipientPage.screenshot({
      path: join(testInfo.outputDir, "i02.4", `dashboard-${width}.png`),
      fullPage: true,
    });
  }

  await recipientPage.setViewportSize({ width: 1440, height: 900 });
  await recipientPage
    .locator('[data-slot="card"]')
    .filter({ hasText: championshipName })
    .filter({ hasText: "Pendente" })
    .getByRole("link", { name: "Ver convite" })
    .click();
  await expect(recipientPage).toHaveURL(`/invitations/${invitationId}`);
  await expect(
    recipientPage.getByRole("heading", { name: championshipName }),
  ).toBeVisible();
  await checkA11y(recipientPage, "pending invitation details");
  await recipientPage.keyboard.press("Tab");
  const acceptButton = recipientPage.getByRole("button", {
    name: "Aceitar convite",
  });
  await tabUntilFocused(recipientPage, acceptButton);
  await mkdir(join(testInfo.outputDir, "i02.4"), { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await recipientPage.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(recipientPage, width);
    await recipientPage.screenshot({
      path: join(testInfo.outputDir, "i02.4", `invitation-${width}.png`),
      fullPage: true,
    });
  }
  await recipientPage.setViewportSize({ width: 1440, height: 900 });
  await recipientPage.route("**/invitations/**", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    await route.continue();
  });
  await acceptButton.focus();
  await recipientPage.keyboard.press("Enter");
  const pendingAcceptButton = recipientPage.getByRole("button", {
    name: /Processando/,
  });
  await expect(pendingAcceptButton).toBeDisabled();
  await expect(
    recipientPage.getByRole("link", { name: "Acessar campeonato" }),
  ).toBeVisible();
  await recipientPage.unroute("**/invitations/**");
  await recipientPage.getByRole("link", { name: "Acessar campeonato" }).click();
  await expect(recipientPage).toHaveURL(new RegExp(`${championshipId}$`));
  await expect(
    recipientPage.getByRole("heading", { name: championshipName }),
  ).toBeVisible();
  await expect(
    recipientPage.getByText("Colaboradora", { exact: true }),
  ).toBeVisible();
  await expect(
    recipientPage.getByText("Somente visualização", { exact: true }),
  ).toBeVisible();
  await expect(
    recipientPage.getByRole("link", { name: "Editar informações" }),
  ).toHaveCount(0);
  await checkA11y(recipientPage, "read-only collaborator championship details");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await recipientPage.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(recipientPage, width);
    await recipientPage.screenshot({
      path: join(testInfo.outputDir, "i02.4", `read-only-${width}.png`),
      fullPage: true,
    });
  }

  await recipientPage.goto(`${detailPath}/edit`);
  await expect(
    recipientPage.getByText("Acesso somente para leitura", { exact: true }),
  ).toBeVisible();
  await expect(recipientPage.getByLabel("Nome do campeonato *")).toHaveCount(0);

  await recipientPage.goto("/dashboard");
  const championshipCard = recipientPage.getByRole("link", {
    name: `Ver detalhes: ${championshipName}`,
  });
  await expect(championshipCard).toBeVisible();

  const accountContext = await browser.newContext();
  const accountPage = await accountContext.newPage();
  accountPage.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      directApiRequests.push(request.url());
    }
  });
  await login(accountPage, organizerA);
  await mkdir(join(testInfo.outputDir, "i02.4"), { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await accountPage.setViewportSize({ width, height: 900 });
    const { details: accountMenu, identifier } =
      await openAccountAndReadIdentifier(accountPage, width);
    if (width === 390) expect(identifier).toBe(recipientUserId);
    await checkA11y(accountPage, `account menu at ${width}px`);
    await accountPage.screenshot({
      path: join(testInfo.outputDir, "i02.4", `account-menu-${width}.png`),
      fullPage: true,
    });
    await accountMenu.locator("summary").click();
  }

  await accountPage.setViewportSize({ width: 390, height: 844 });
  const { details: mobileMenu } = await openAccountAndReadIdentifier(
    accountPage,
    390,
  );
  await accountPage
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"]);
  await mobileMenu
    .getByRole("button", { name: "Copiar identificador" })
    .click();
  await expect(accountPage.getByRole("status")).toContainText(
    "Identificador copiado",
  );
  await expect
    .poll(() => accountPage.evaluate(() => navigator.clipboard.readText()))
    .toBe(recipientUserId);
  expect(directApiRequests).toEqual([]);
  await accountContext.close();

  const unrelatedContext = await browser.newContext();
  const unrelatedPage = await unrelatedContext.newPage();
  await login(unrelatedPage, organizerB);
  await expect(
    unrelatedPage.getByText("Você ainda não tem campeonatos"),
  ).toBeVisible();
  await unrelatedPage.goto(detailPath as string);
  await expect(
    unrelatedPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await unrelatedContext.close();
  await recipientContext.close();
});

test("owner administers collaborator access through the approved interfaces", async ({
  browser,
  page,
}, testInfo) => {
  const ownerEmail = `i025-owner-${Date.now()}@squadra.test`;
  const ownerPassword = `SquadraE2e!${randomUUID()}Owner`;
  const screenshots = join(testInfo.outputDir, "i02.5");
  await mkdir(screenshots, { recursive: true });

  await registerOrganizer(page, ownerEmail, ownerPassword);
  const { details: ownerMenu, identifier: ownerId } =
    await openAccountAndReadIdentifier(page, 1280);
  await ownerMenu.locator("summary").click();
  await page.goto("/championships/new");
  const championshipName = `I02.5 Collaboration ${Date.now()}`;
  await page.getByLabel("Nome do campeonato *").fill(championshipName);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailsLink = page.getByRole("link", {
    name: "Ver detalhes do campeonato",
  });
  const detailPath = await detailsLink.getAttribute("href");
  expect(detailPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
  const championshipId = (detailPath as string).split("/").at(-1) as string;
  const collaboratorsPath = `${detailPath}/collaborators`;
  await page.goto(`${detailPath}/edit`);
  await expect(
    page.getByRole("textbox", { name: "Nome do campeonato *" }),
  ).toBeVisible();

  const recipientContext = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const recipientPage = await recipientContext.newPage();
  await login(recipientPage, organizerA);
  const { details: recipientMenu, identifier: recipientId } =
    await openAccountAndReadIdentifier(recipientPage, 1280);
  await recipientMenu
    .getByRole("button", { name: "Copiar identificador" })
    .click();
  await expect(recipientMenu.getByRole("status")).toHaveText(
    "Identificador copiado.",
  );
  await expect
    .poll(() => recipientPage.evaluate(() => navigator.clipboard.readText()))
    .toBe(recipientId);
  await recipientMenu.locator("summary").click();

  const unrelatedContext = await browser.newContext();
  const unrelatedPage = await unrelatedContext.newPage();
  await login(unrelatedPage, organizerB);
  const { details: unrelatedMenu, identifier: unrelatedId } =
    await openAccountAndReadIdentifier(unrelatedPage, 1280);
  await unrelatedMenu.locator("summary").click();

  await page.goto(collaboratorsPath);
  await expect(
    page.getByRole("heading", { name: "Organizadoras", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Nenhuma colaboradora além da proprietária",
    }),
  ).toBeVisible();
  await checkA11y(page, "owner collaborators empty state");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(screenshots, `collaborators-empty-${width}.png`),
      fullPage: true,
    });
  }

  await page
    .getByRole("link", { name: "Convidar organizadora" })
    .first()
    .click();
  await checkA11y(page, "invite organizer form");
  const recipientInput = page.getByLabel("Identificador Squadra *");
  await recipientInput.fill("not-a-squadra-id");
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect
    .poll(() =>
      recipientInput.evaluate(
        (input: HTMLInputElement) => input.validity.valid,
      ),
    )
    .toBe(false);
  await recipientInput.fill(recipientId);
  for (const width of [360, 390, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(screenshots, `invite-organizer-${width}.png`),
      fullPage: true,
    });
  }
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Convite enviado" }),
  ).toContainText("Convite enviado");
  await page.getByRole("link", { name: "Ver convites enviados" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/championships/${championshipId}/collaborators/invitations$`),
  );

  await page.goto(`${collaboratorsPath}/invite`);
  await page.getByLabel("Identificador Squadra *").fill(unrelatedId);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Convite enviado" }),
  ).toContainText("Convite enviado");
  await page.goto(`${collaboratorsPath}/invitations`);
  await expect(page).toHaveURL(`${collaboratorsPath}/invitations`);
  await checkA11y(page, "sent invitations management");
  const unrelatedInvitation = page
    .locator('[data-slot="card"]')
    .filter({ hasText: unrelatedId })
    .first();
  await expect(unrelatedInvitation.getByText("Pendente")).toBeVisible();
  for (const width of [360, 390, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(screenshots, `sent-invitations-${width}.png`),
      fullPage: true,
    });
  }
  await unrelatedInvitation
    .getByRole("button", { name: "Cancelar convite" })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Convite cancelado." }),
  ).toContainText("Convite cancelado.");
  await expect(
    unrelatedInvitation.getByText("Cancelado", { exact: true }),
  ).toBeVisible();
  await unrelatedInvitation
    .getByRole("button", { name: "Renovar convite" })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Um novo convite foi enviado." }),
  ).toContainText("Um novo convite foi enviado.");
  const renewedInvitation = page
    .locator('[data-slot="card"]')
    .filter({ hasText: unrelatedId })
    .first();
  await expect(renewedInvitation.getByText("Pendente")).toBeVisible();

  await unrelatedPage.goto("/dashboard");
  await expect(
    unrelatedPage.getByRole("heading", { name: championshipName }).first(),
  ).toBeVisible();
  await checkA11y(unrelatedPage, "dashboard with received invitation");
  await mkdir(join(screenshots, "received-invitation"), { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(unrelatedPage, width);
    await unrelatedPage.screenshot({
      path: join(screenshots, "received-invitation", `dashboard-${width}.png`),
      fullPage: true,
    });
  }
  await unrelatedPage
    .locator('[data-slot="card"]')
    .filter({ hasText: championshipName })
    .filter({ hasText: "Pendente" })
    .getByRole("link", { name: "Ver convite" })
    .click();
  await expect(unrelatedPage).toHaveURL(/\/invitations\/[0-9a-f-]{36}$/i);
  await expect(
    unrelatedPage.getByRole("heading", { name: championshipName }),
  ).toBeVisible();
  await checkA11y(unrelatedPage, "invitation details before decline");
  await unrelatedPage.getByRole("button", { name: "Recusar convite" }).click();
  await expect(
    unrelatedPage.getByText("Você recusou este convite.", { exact: true }),
  ).toBeVisible();

  await recipientPage.goto("/dashboard");
  await expect(
    recipientPage.getByRole("heading", { name: championshipName }).first(),
  ).toBeVisible();
  await recipientPage
    .locator('[data-slot="card"]')
    .filter({ hasText: championshipName })
    .filter({ hasText: "Pendente" })
    .getByRole("link", { name: "Ver convite" })
    .click();
  await expect(recipientPage).toHaveURL(/\/invitations\/[0-9a-f-]{36}$/i);
  await expect(
    recipientPage.getByRole("heading", { name: championshipName }),
  ).toBeVisible();
  const invitationPath = recipientPage.url();
  await checkA11y(recipientPage, "recipient invitation before acceptance");
  await recipientPage.getByRole("button", { name: "Aceitar convite" }).click();
  const acceptedAccessLink = recipientPage.getByRole("link", {
    name: "Acessar campeonato",
  });
  await expect(acceptedAccessLink).toBeVisible();
  await acceptedAccessLink.click();
  await expect(recipientPage).toHaveURL(
    new RegExp(`/championships/${championshipId}$`),
  );
  await expect(
    recipientPage.getByRole("heading", { name: championshipName }),
  ).toBeVisible();
  await expect(
    recipientPage.getByText("Somente visualização", { exact: true }),
  ).toBeVisible();
  await expect(
    recipientPage.getByRole("link", { name: "Gerenciar organizadoras" }),
  ).toHaveCount(0);
  await checkA11y(recipientPage, "read-only championship details");
  await recipientPage.goto(collaboratorsPath);
  await expect(
    recipientPage
      .getByRole("status")
      .filter({ hasText: "Gestão exclusiva da proprietária" }),
  ).toContainText("Gestão exclusiva da proprietária");

  await page.goto(collaboratorsPath);
  const recipientMember = page
    .locator('[data-slot="card"]')
    .filter({ hasText: recipientId });
  await expect(recipientMember).toHaveCount(1);
  await expect(recipientMember.getByText("COLLABORATOR")).toBeVisible();
  await expect(
    recipientMember.getByText("Somente visualização", { exact: true }),
  ).toBeVisible();
  const ownerMember = page
    .locator('[data-slot="card"]')
    .filter({ hasText: ownerId });
  await expect(ownerMember.getByText("OWNER")).toBeVisible();
  await expect(ownerMember.getByText("Proprietária protegida")).toBeVisible();
  await expect(ownerMember.getByRole("button")).toHaveCount(0);
  await checkA11y(page, "owner collaborators populated state");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(screenshots, `collaborators-populated-${width}.png`),
      fullPage: true,
    });
  }
  await recipientMember
    .getByRole("link", { name: "Editar permissões" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Editar permissões", level: 1 }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  await checkA11y(page, "edit collaborator permissions");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(screenshots, `edit-permissions-${width}.png`),
      fullPage: true,
    });
  }
  await page.getByLabel("Editar informações do campeonato").check();
  await page
    .getByLabel("Justificativa *")
    .fill("Responsável pela atualização do campeonato");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Permissões atualizadas" }),
  ).toContainText("Permissões atualizadas");
  await recipientPage.goto(detailPath as string);
  await expect(
    recipientPage.getByRole("link", { name: "Editar informações" }),
  ).toBeVisible();
  await recipientPage.getByRole("link", { name: "Editar informações" }).click();
  await expect(recipientPage).toHaveURL(
    /\/championships\/[0-9a-f-]{36}\/edit$/i,
  );
  await expect(
    recipientPage.getByRole("textbox", { name: "Nome do campeonato *" }),
  ).toBeVisible();
  const editedName = `${championshipName} Collaborator Edit`;
  await recipientPage.getByLabel("Nome do campeonato *").fill(editedName);
  await recipientPage
    .getByRole("button", { name: "Salvar alterações" })
    .click();
  await expect(
    recipientPage.getByRole("heading", { name: editedName }),
  ).toBeVisible();

  const staleMembersPage = await page.context().newPage();
  await staleMembersPage.goto(collaboratorsPath);
  await page.goto(collaboratorsPath);
  const refreshedMember = page
    .locator('[data-slot="card"]')
    .filter({ hasText: recipientId });
  await refreshedMember
    .getByRole("link", { name: "Editar permissões" })
    .click();
  await expect(
    page.getByLabel("Editar informações do campeonato"),
  ).toBeChecked();
  await page.getByLabel("Editar informações do campeonato").uncheck();
  await page
    .getByLabel("Justificativa *")
    .fill("A edição do campeonato foi concluída");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Permissões atualizadas" }),
  ).toContainText("Permissões atualizadas");
  await recipientPage.goto(`${detailPath}/edit`);
  await expect(
    recipientPage
      .getByRole("status")
      .filter({ hasText: "Acesso somente para leitura" }),
  ).toContainText("Acesso somente para leitura");

  const memberToRemove = staleMembersPage
    .locator('[data-slot="card"]')
    .filter({ hasText: recipientId });
  const removeTrigger = memberToRemove.getByRole("button", { name: "Remover" });
  await removeTrigger.click();
  const dialog = staleMembersPage.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Remover organizadora?" }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Justificativa *")).toBeFocused();
  await staleMembersPage.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(removeTrigger).toBeFocused();
  await removeTrigger.click();
  await dialog.evaluate(async (element) => {
    await Promise.all(
      element
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
  await checkA11y(staleMembersPage, "remove collaborator confirmation");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await expectNoHorizontalOverflow(staleMembersPage, width);
    await staleMembersPage.screenshot({
      path: join(screenshots, `remove-organizer-${width}.png`),
      fullPage: true,
    });
  }
  await dialog
    .getByLabel("Justificativa *")
    .fill("Encerramento da colaboração");
  const removeButton = dialog.getByRole("button", {
    name: "Remover organizadora",
  });
  await removeButton.focus();
  await staleMembersPage.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText(
    "A associação foi alterada",
  );
  await expect(dialog.getByLabel("Justificativa *")).toHaveValue(
    "Encerramento da colaboração",
  );
  await dialog
    .getByRole("button", {
      name: "Revisar e confirmar usando a versão atual",
    })
    .click();
  await removeButton.focus();
  await staleMembersPage.keyboard.press("Enter");
  await expect(dialog.getByRole("status")).toContainText(
    "Acesso da colaboradora removido",
  );
  await dialog.getByRole("button", { name: "Concluir" }).click();
  await expect(
    staleMembersPage
      .locator('[data-slot="card"]')
      .filter({ hasText: recipientId }),
  ).toHaveCount(0);
  await staleMembersPage.close();

  await recipientPage.goto(detailPath as string);
  await expect(
    recipientPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await recipientPage.goto(invitationPath);
  await expect(
    recipientPage.getByText("Aceito", { exact: true }),
  ).toBeVisible();
  await recipientPage.getByRole("link", { name: "Acessar campeonato" }).click();
  await expect(recipientPage).toHaveURL(detailPath as string);
  await expect(
    recipientPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();

  await unrelatedPage.goto(detailPath as string);
  await expect(
    unrelatedPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await unrelatedContext.close();
  await recipientContext.close();
});

test("organizer session expires and protected details stay inaccessible", async ({
  page,
}) => {
  await login(page);
  await page.waitForTimeout(62_000);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("collector outage does not block championship, category and team writes and telemetry recovers", async ({
  page,
  request,
}) => {
  await login(page);
  const name = `Collector Outage ${Date.now()}`;
  try {
    controlDisposableService("stop", "otel-collector");
    await page.goto("/championships/new");
    await page.getByLabel("Nome do campeonato *").fill(name);
    await page.getByRole("button", { name: "Criar campeonato" }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();

    const detailsLink = page.getByRole("link", {
      name: "Ver detalhes do campeonato",
    });
    const detailPath = await detailsLink.getAttribute("href");
    expect(detailPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
    await detailsLink.click();
    await page.getByRole("link", { name: "Editar informações" }).click();
    await page.getByLabel("Nome do campeonato *").fill(`${name} Edited`);
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(
      page.getByRole("heading", { name: `${name} Edited` }),
    ).toBeVisible();

    const categoryName = `Collector Category ${Date.now()}`;
    await page.goto(`${detailPath}/categories/new`);
    await page.getByLabel("Nome da categoria").fill(categoryName);
    await page
      .getByLabel("Justificativa *")
      .fill("Criar categoria com collector indisponível");
    await page.getByRole("button", { name: "Criar categoria" }).click();
    await expect(
      page.getByText("Categoria criada.", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Ver categorias" }).click();

    const categoryRow = page
      .locator('[aria-label="Lista de categorias"] li')
      .filter({ hasText: categoryName });
    const categoryEditHref = await categoryRow
      .getByRole("link", { name: "Editar" })
      .getAttribute("href");
    expect(categoryEditHref).toMatch(/\/categories\/[0-9a-f-]{36}\/edit$/i);
    const categoryId = (categoryEditHref as string).split("/").at(-2);

    await page.goto(categoryEditHref as string);
    await page.getByLabel("Nome da categoria").fill(`${categoryName} Edited`);
    await page
      .getByLabel("Justificativa *")
      .fill("Editar categoria com collector indisponível");
    await page.getByRole("button", { name: "Salvar categoria" }).click();
    await expect(
      page.getByText("Categoria atualizada.", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Ver categorias" }).click();

    const teamName = `Collector Team ${Date.now()}`;
    await page.goto(`${detailPath}/teams/new?categoryId=${categoryId}`);
    await page.getByLabel(/Nome da equipe/).fill(teamName);
    await page
      .getByLabel("Justificativa *")
      .fill("Criar equipe com collector indisponível");
    await page.getByRole("button", { name: "Criar equipe" }).click();
    await expect(
      page.getByText("Equipe cadastrada.", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Ver equipes" }).click();

    const teamsPath = `${detailPath}/teams`;
    await page.goto(teamsPath);
    const teamRow = page
      .locator('[aria-label="Lista de equipes"] li')
      .filter({ hasText: teamName });
    const teamEditHref = await teamRow
      .getByRole("link", { name: "Editar" })
      .getAttribute("href");
    expect(teamEditHref).toMatch(
      /\/categories\/[0-9a-f-]{36}\/teams\/[0-9a-f-]{36}\/edit$/i,
    );

    await page.goto(teamEditHref as string);
    await page.getByLabel(/Nome da equipe/).fill(`${teamName} Edited`);
    await page
      .getByLabel(/Justificativa/)
      .fill("Editar equipe com collector indisponível");
    await page.getByRole("button", { name: "Salvar equipe" }).click();
    await expect(
      page.getByText("Equipe atualizada.", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Ver equipes" }).click();

    const updatedTeamRow = page
      .locator('[aria-label="Lista de equipes"] li')
      .filter({ hasText: `${teamName} Edited` });
    await updatedTeamRow.getByRole("button", { name: "Remover" }).click();
    const teamRemovalDialog = page.getByRole("dialog", {
      name: "Excluir equipe?",
    });
    await teamRemovalDialog
      .getByLabel("Justificativa *")
      .fill("Remover equipe com collector indisponível");
    await teamRemovalDialog
      .getByRole("button", { name: "Excluir equipe" })
      .click();
    await expect(
      teamRemovalDialog.getByText("Equipe removida permanentemente."),
    ).toBeVisible();
    await teamRemovalDialog.getByRole("button", { name: "Fechar" }).click();

    await page.goto(`${detailPath}/categories`);
    const emptyCategoryRow = page
      .locator('[aria-label="Lista de categorias"] li')
      .filter({ hasText: `${categoryName} Edited` });
    await expect(emptyCategoryRow).toContainText("0 equipes");
    await emptyCategoryRow.getByRole("button", { name: "Remover" }).click();
    const categoryRemovalDialog = page.getByRole("dialog", {
      name: "Remover categoria?",
    });
    await categoryRemovalDialog
      .getByLabel("Justificativa *")
      .fill("Remover categoria vazia com collector indisponível");
    await categoryRemovalDialog
      .getByRole("button", { name: "Confirmar remoção" })
      .click();
    await expect(
      categoryRemovalDialog.getByText("Categoria removida permanentemente."),
    ).toBeVisible();
    await categoryRemovalDialog.getByRole("button", { name: "Fechar" }).click();
  } finally {
    controlDisposableService("up", "-d", "--wait", "otel-collector");
  }

  const healthUrl = `http://127.0.0.1:${process.env.SQUADRA_E2E_OTEL_HEALTH_PORT ?? "13135"}/`;
  await expect
    .poll(async () => (await request.get(healthUrl)).status())
    .toBe(200);
  await page.goto("/dashboard");
  await expect(
    page.getByRole("link", { name: `Ver detalhes: ${name} Edited` }),
  ).toBeVisible();
  await expect
    .poll(
      () => {
        const output = controlDisposableService(
          "logs",
          "--no-color",
          "--since=60s",
          "otel-collector",
        );
        return (
          output.includes("squadra.upstream.requests") &&
          output.includes("http.server.requests") &&
          output.includes("jvm.memory.used") &&
          parseCollectorSpans(output).length > 0
        );
      },
      { timeout: 30_000, intervals: [500, 1_000, 2_000] },
    )
    .toBe(true);
  const collectorOutput = controlDisposableService(
    "logs",
    "--no-color",
    "--since=60s",
    "otel-collector",
  );
  expect(collectorOutput).toMatch(/"spans"\s*:\s*[1-9]\d*/i);
  expect(collectorOutput).not.toContain(name);
  expect(collectorOutput).not.toContain(
    "Criar categoria com collector indisponível",
  );
  expect(collectorOutput).not.toContain("Authorization=Basic");
  const collectorOutputWithoutCollectorInstanceIds = collectorOutput.replace(
    /"service\.instance\.id"\s*:\s*"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/giu,
    '"service.instance.id":"<collector-instance>"',
  );
  expect(collectorOutputWithoutCollectorInstanceIds).not.toMatch(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/iu,
  );
});

test("distributed traces correlate Next.js, Quarkus and PostgreSQL spans", async ({
  page,
}) => {
  const existingSpans = parseCollectorSpans(
    controlDisposableService(
      "logs",
      "--no-color",
      "--since=60s",
      "otel-collector",
    ),
  );
  const existingSpanKeys = new Set(
    existingSpans.map((span) => `${span.traceId}:${span.spanId}`),
  );

  await login(page);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Meus campeonatos" }).first(),
  ).toBeVisible();

  const evidence: { value: ReturnType<typeof findDistributedTrace> } = {
    value: null,
  };
  await expect
    .poll(
      () => {
        const output = controlDisposableService(
          "logs",
          "--no-color",
          "--since=60s",
          "otel-collector",
        );
        const newSpans = parseCollectorSpans(output).filter(
          (span) => !existingSpanKeys.has(`${span.traceId}:${span.spanId}`),
        );
        evidence.value = findDistributedTrace(newSpans, "/dashboard");
        return evidence.value !== null;
      },
      { timeout: 20_000, intervals: [250, 500, 1_000] },
    )
    .toBe(true);

  const foundEvidence = evidence.value;
  expect(foundEvidence).not.toBeNull();
  if (!foundEvidence) {
    throw new Error("Expected a correlated distributed trace.");
  }

  const sanitizedEvidence = {
    traceId: foundEvidence.traceId,
    spans: [
      foundEvidence.webRouteSpan,
      foundEvidence.webClientSpan,
      foundEvidence.apiSpan,
      foundEvidence.databaseSpan,
    ].map(
      ({
        traceId,
        spanId,
        parentSpanId,
        serviceName,
        name,
        kind,
        status,
        startTime,
        endTime,
      }) => ({
        traceId,
        spanId,
        parentSpanId,
        serviceName,
        name,
        kind,
        status,
        startTime,
        endTime,
      }),
    ),
  };
  console.info(
    `Sanitized distributed trace evidence: ${JSON.stringify(sanitizedEvidence)}`,
  );
});

test("database outage is sanitized and the organizer can retry after recovery", async ({
  page,
  request,
}) => {
  await login(page);
  await page.goto("/championships/new");
  const name = `Database Recovery ${Date.now()}`;
  await page.getByLabel("Nome do campeonato *").fill(name);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailsLink = page.getByRole("link", {
    name: "Ver detalhes do campeonato",
  });
  const detailPath = await detailsLink.getAttribute("href");
  expect(detailPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
  await detailsLink.click();
  await expect(page).toHaveURL(/\/championships\/[0-9a-f-]{36}$/i);
  await page.getByRole("link", { name: "Editar informações" }).click();
  const updatedName = `${name} Recovered`;
  await page.getByLabel("Nome do campeonato *").fill(updatedName);

  controlDisposableService("stop", "postgres");
  try {
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    const databaseError = page.locator('[role="alert"][data-slot="alert"]');
    await expect(databaseError).toContainText(
      "Não foi possível salvar as alterações.",
    );
    await expect(databaseError).not.toContainText(
      /database|postgres|password|exception/i,
    );
    await expect(page.getByLabel("Nome do campeonato *")).toHaveValue(
      updatedName,
    );
  } finally {
    controlDisposableService("up", "-d", "--wait", "postgres");
  }

  await expect
    .poll(async () =>
      (await request.get("http://127.0.0.1:8081/q/health/ready")).status(),
    )
    .toBe(200);
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("heading", { name: updatedName })).toBeVisible();
  await page.goto(detailPath as string);
  await expect(page.getByRole("heading", { name: updatedName })).toBeVisible();
});

test("team administration uses real categories, counts and independent permissions", async ({
  browser,
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const suffix = Date.now();
  const ownerEmail = `i035-owner-${suffix}@squadra.test`;
  const ownerPassword = "SquadraE2e!2026TeamOwner";
  const collaboratorEmail = `i035-collaborator-${suffix}@squadra.test`;
  const collaboratorPassword = "SquadraE2e!2026TeamCollaborator";
  const outsiderEmail = `i035-outsider-${suffix}@squadra.test`;
  const outsiderPassword = "SquadraE2e!2026TeamOutsider";
  const directBackendRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      directBackendRequests.push(request.url());
    }
  });

  await registerOrganizer(page, ownerEmail, ownerPassword);
  const championshipName = `I03.5 Teams ${suffix}`;
  await page.goto("/championships/new");
  await page.getByLabel("Nome do campeonato *").fill(championshipName);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailsLink = page.getByRole("link", {
    name: "Ver detalhes do campeonato",
  });
  const detailPath = await detailsLink.getAttribute("href");
  expect(detailPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
  const championshipId = (detailPath as string).split("/").at(-1) as string;
  const categoriesPath = `${detailPath}/categories`;
  const teamsPath = `${detailPath}/teams`;

  async function reauthenticate(target: Page, email: string, password: string) {
    await target.goto("/auth/logout");
    await login(target, { email, password });
  }

  await page.goto(teamsPath);
  await expect(
    page.getByText(
      "Cadastre uma categoria antes de registrar equipes neste campeonato.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Criar categoria" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Nova equipe" })).toHaveCount(0);
  await checkA11y(page, "I03.5 teams empty state without categories");

  async function createCategory(name: string) {
    await page.goto(`${detailPath}/categories/new`);
    await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
    await page.getByLabel("Nome da categoria").fill(name);
    await page.getByLabel("Justificativa *").fill(`Criar ${name}`);
    await page.getByRole("button", { name: "Criar categoria" }).click();
    await expect(
      page.getByText("Categoria criada.", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Ver categorias" }).click();
    const row = page.locator("li").filter({ hasText: name });
    const editHref = await row
      .getByRole("link", { name: "Editar" })
      .getAttribute("href");
    expect(editHref).toMatch(/\/categories\/[0-9a-f-]{36}\/edit$/i);
    return (editHref as string).split("/").at(-2) as string;
  }

  const category15Id = await createCategory("Sub-15");
  const category17Id = await createCategory("Sub-17");

  // The disposable provider intentionally uses a 60-second session. Re-login
  // the same owner before the longer team journey so the scenario validates
  // persisted identity and data without crossing the session-expiry boundary.
  await page.goto("/auth/logout");
  await login(page, { email: ownerEmail, password: ownerPassword });

  async function createTeam(
    categoryId: string,
    name: string,
    verifyPendingState = false,
  ) {
    await page.goto(`${teamsPath}/new?categoryId=${categoryId}`);
    await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
    await expect(page.locator("#team-category")).toHaveValue(categoryId);
    await page.getByLabel(/Nome da equipe/).fill(name);
    await page.getByLabel("Justificativa *").fill(`Cadastrar ${name}`);
    const submit = page.locator('form button[type="submit"]');
    if (verifyPendingState) {
      let releaseRequest: (() => void) | undefined;
      let confirmRequest: (() => void) | undefined;
      const intercepted = new Promise<void>((resolve) => {
        confirmRequest = resolve;
      });
      const blockedRequest = new Promise<void>((resolve) => {
        releaseRequest = resolve;
      });
      await page.route("**/*", async (route) => {
        const request = route.request();
        if (
          request.method() === "POST" &&
          new URL(request.url()).pathname.endsWith("/teams/new")
        ) {
          confirmRequest?.();
          await blockedRequest;
        }
        await route.continue();
      });
      await tabUntilFocused(page, submit);
      await page.keyboard.press("Enter");
      await intercepted;
      await expect(submit).toBeDisabled();
      await expect(submit).toContainText("Salvando…");
      releaseRequest?.();
      await page.unrouteAll({ behavior: "wait" });
    } else {
      await submit.click();
    }
  }

  await createTeam(category15Id, "Panteras FC", true);
  await expect(
    page.getByText("Equipe cadastrada.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ver equipes" }).click();
  await expect(
    page.getByRole("heading", { name: "Panteras FC" }),
  ).toBeVisible();
  await createTeam(category17Id, "Panteras FC");
  await expect(
    page.getByText("Equipe cadastrada.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ver equipes" }).click();
  await page.goto(teamsPath);
  await expect(page.getByRole("heading", { name: "Panteras FC" })).toHaveCount(
    2,
  );

  await createTeam(category15Id, "Panteras FC");
  await expect(
    page.getByText("Já existe uma equipe com esse nome nesta categoria.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel(/Nome da equipe/)).toHaveValue("Panteras FC");

  await page.goto(categoriesPath);
  const categoryRows = page.locator('[aria-label="Lista de categorias"] li');
  await expect(categoryRows.filter({ hasText: "Sub-15" })).toContainText(
    "1 equipe",
  );
  await expect(categoryRows.filter({ hasText: "Sub-17" })).toContainText(
    "1 equipe",
  );
  await expect(
    categoryRows
      .filter({ hasText: "Sub-15" })
      .getByRole("link", { name: "Ver equipes" }),
  ).toHaveAttribute("href", new RegExp(`teams\\?categoryId=${category15Id}`));

  await page.goto(teamsPath);
  await checkA11y(page, "I03.5 populated team list");
  await mkdir(join(testInfo.outputDir, "i03.5"), { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(testInfo.outputDir, "i03.5", `teams-list-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("searchbox", { name: "Buscar equipe" }).fill("panteras");
  await page.getByRole("button", { name: "Filtrar equipes" }).click();
  await expect(page).toHaveURL(/\?q=panteras$/i);
  await expect(page.getByRole("heading", { name: "Panteras FC" })).toHaveCount(
    2,
  );
  await page.getByLabel("Filtrar por categoria").selectOption(category15Id);
  await page.getByRole("button", { name: "Filtrar equipes" }).click();
  await expect(page).toHaveURL(
    new RegExp(`q=panteras&categoryId=${category15Id}`),
  );
  await expect(page.getByRole("heading", { name: "Panteras FC" })).toHaveCount(
    1,
  );
  await page.getByRole("link", { name: "Limpar filtros" }).click();
  await expect(page).toHaveURL(teamsPath);
  await expect(
    page.getByRole("searchbox", { name: "Buscar equipe" }),
  ).toHaveValue("");
  await expect(page.getByLabel("Filtrar por categoria")).toHaveValue("");
  await expect(page.getByRole("heading", { name: "Panteras FC" })).toHaveCount(
    2,
  );

  const firstTeamRow = page
    .locator('[aria-label="Lista de equipes"] li')
    .filter({ hasText: "Panteras FC" })
    .filter({ hasText: "Sub-15" })
    .first();
  const firstTeamActions = firstTeamRow.locator(
    'summary[aria-label="Ações da equipe Panteras FC"]',
  );
  await firstTeamActions.focus();
  await page.keyboard.press("Enter");
  const firstTeamMenu = firstTeamRow.locator("details[open]");
  const firstTeamEdit = firstTeamMenu.getByRole("link", { name: "Editar" });
  await expect(firstTeamEdit).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(firstTeamEdit).toBeFocused();
  await expect(firstTeamEdit).toBeInViewport({ ratio: 0.9 });
  await checkA11y(page, "I03.5 mobile team action menu");
  await page.screenshot({
    path: join(testInfo.outputDir, "i03.5", "teams-actions-390.png"),
  });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    /\/categories\/[0-9a-f-]{36}\/teams\/[0-9a-f-]{36}\/edit$/i,
  );
  await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
  await checkA11y(page, "I03.5 team edit form");
  await mkdir(join(testInfo.outputDir, "i03.5"), { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(testInfo.outputDir, "i03.5", `team-edit-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 900 });
  const editPath = page.url();
  await reauthenticate(page, ownerEmail, ownerPassword);
  await page.goto(editPath);
  await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
  const staleEditPage = await page.context().newPage();
  await staleEditPage.goto(editPath);
  await expect(staleEditPage.locator("form")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
  await expect(staleEditPage.getByLabel(/Nome da equipe/)).toHaveValue(
    "Panteras FC",
  );
  const updatedTeamName = "Panteras do Sul";
  await page.getByLabel(/Nome da equipe/).fill(updatedTeamName);
  await expect(page.getByLabel(/Nome da equipe/)).toHaveValue(updatedTeamName);
  await page.getByLabel(/Justificativa/).fill("Atualizar nome da equipe");
  await expect(page.getByLabel(/Justificativa/)).toHaveValue(
    "Atualizar nome da equipe",
  );
  await expect(page.getByLabel(/Nome da equipe/)).toHaveValue(updatedTeamName);
  await page.getByRole("button", { name: "Salvar equipe" }).click();
  await expect(
    page.getByText("Equipe atualizada.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel(/Nome da equipe/)).toHaveValue(updatedTeamName);
  let finalTeamName = updatedTeamName;
  const conflictTeamName = "Panteras do Sul revisadas";
  await staleEditPage.getByLabel(/Nome da equipe/).fill(conflictTeamName);
  await staleEditPage
    .getByLabel(/Justificativa/)
    .fill("Revisar alteração concorrente");
  await staleEditPage.getByRole("button", { name: "Salvar equipe" }).click();
  await expect(
    staleEditPage.getByText(/A equipe foi alterada por outra pessoa/),
  ).toBeVisible();
  await expect(staleEditPage.getByLabel(/Nome da equipe/)).toHaveValue(
    conflictTeamName,
  );
  await staleEditPage
    .getByRole("button", {
      name: "Manter minha edição e usar a versão atual",
    })
    .click();
  await staleEditPage.getByRole("button", { name: "Salvar equipe" }).click();
  await expect(
    staleEditPage.getByText("Equipe atualizada.", { exact: true }),
  ).toBeVisible();
  finalTeamName = conflictTeamName;
  await staleEditPage.close();
  await page.getByRole("link", { name: "Ver equipes" }).click();
  await expect(
    page.getByText(finalTeamName, { exact: true }).first(),
  ).toBeVisible();

  const collaboratorContext = await browser.newContext();
  const collaboratorPage = await collaboratorContext.newPage();
  await registerOrganizer(
    collaboratorPage,
    collaboratorEmail,
    collaboratorPassword,
  );
  const { details: collaboratorMenu, identifier: collaboratorUserId } =
    await openAccountAndReadIdentifier(collaboratorPage, 390);
  await collaboratorMenu.locator("summary").click();

  await page.goto(`${detailPath}/collaborators/invite`);
  await page.getByLabel("Identificador Squadra *").fill(collaboratorUserId);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(
    page.getByText("Convite enviado", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.goto("/dashboard");
  await expect(collaboratorPage.getByText(championshipName)).toBeVisible();
  await collaboratorPage.getByRole("link", { name: "Ver convite" }).click();
  await collaboratorPage
    .getByRole("button", { name: "Aceitar convite" })
    .click();
  await collaboratorPage
    .getByRole("link", { name: "Acessar campeonato" })
    .click();

  await reauthenticate(page, ownerEmail, ownerPassword);
  await reauthenticate(
    collaboratorPage,
    collaboratorEmail,
    collaboratorPassword,
  );

  async function setCollaboratorPermission(
    permission: "Gerenciar categorias" | "Gerenciar equipes",
    granted: boolean,
    reason: string,
  ) {
    await page.goto(
      `${detailPath}/collaborators/${collaboratorUserId}/permissions`,
    );
    const checkbox = page.getByRole("checkbox", {
      name: new RegExp(permission),
    });
    if (granted) await checkbox.check();
    else await checkbox.uncheck();
    await page.getByLabel("Justificativa *").fill(reason);
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(
      page.getByText("Permissões atualizadas.", { exact: true }),
    ).toBeVisible();
  }

  await setCollaboratorPermission(
    "Gerenciar categorias",
    true,
    "Permitir organização das categorias",
  );
  await collaboratorPage.goto(`${detailPath}/teams`);
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura"),
  ).toBeVisible();
  await expect(
    collaboratorPage.getByRole("link", { name: "Nova equipe" }),
  ).toHaveCount(0);
  await collaboratorPage.goto(`${detailPath}/teams/new`);
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura"),
  ).toBeVisible();

  await setCollaboratorPermission(
    "Gerenciar categorias",
    false,
    "Remover permissão de categorias",
  );
  await setCollaboratorPermission(
    "Gerenciar equipes",
    true,
    "Permitir gestão de equipes",
  );
  await reauthenticate(
    collaboratorPage,
    collaboratorEmail,
    collaboratorPassword,
  );
  await collaboratorPage.goto(`${detailPath}/teams`);
  await expect(
    collaboratorPage.getByRole("link", { name: "Nova equipe" }),
  ).toBeVisible();
  await expect(
    collaboratorPage.getByRole("link", { name: "Ver equipes" }),
  ).toHaveCount(0);
  await collaboratorPage.goto(`${detailPath}/categories/new`);
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura"),
  ).toBeVisible();
  await collaboratorPage.goto(
    `${detailPath}/teams/new?categoryId=${category15Id}`,
  );
  await collaboratorPage.getByLabel(/Nome da equipe/).fill("Estrelas FC");
  await collaboratorPage
    .getByLabel("Justificativa *")
    .fill("Cadastro pela colaboradora");
  await checkA11y(collaboratorPage, "I03.5 collaborator team creation form");
  await collaboratorPage.getByRole("button", { name: "Criar equipe" }).click();
  await expect(
    collaboratorPage.getByText("Equipe cadastrada.", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.getByRole("link", { name: "Ver equipes" }).click();
  await expect(
    collaboratorPage.getByRole("heading", { name: "Estrelas FC" }),
  ).toBeVisible();

  await setCollaboratorPermission(
    "Gerenciar equipes",
    false,
    "Revogar gestão de equipes",
  );
  await reauthenticate(page, ownerEmail, ownerPassword);
  await reauthenticate(
    collaboratorPage,
    collaboratorEmail,
    collaboratorPassword,
  );
  await collaboratorPage.goto(
    `${detailPath}/teams/new?categoryId=${category15Id}`,
  );
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura"),
  ).toBeVisible();
  await collaboratorPage.goto(`${detailPath}/teams`);
  await expect(
    collaboratorPage.getByRole("link", { name: "Nova equipe" }),
  ).toHaveCount(0);

  await page.goto(categoriesPath);
  const category15Row = page
    .locator('[aria-label="Lista de categorias"] li')
    .filter({ hasText: "Sub-15" });
  await category15Row.getByRole("button", { name: "Remover" }).click();
  const categoryDialog = page.getByRole("dialog", {
    name: "Remover categoria?",
  });
  await categoryDialog
    .getByLabel("Justificativa *")
    .fill("Tentativa com equipes vinculadas");
  await categoryDialog
    .getByRole("button", { name: "Confirmar remoção" })
    .click();
  await expect(
    categoryDialog.getByText(/possui equipes ou outros registros vinculados/),
  ).toBeVisible();

  await page.goto(teamsPath);
  const teamRow = page
    .locator('[aria-label="Lista de equipes"] li')
    .filter({ hasText: finalTeamName });
  const finalTeamActions = teamRow.locator(
    `summary[aria-label="Ações da equipe ${finalTeamName}"]`,
  );
  await finalTeamActions.focus();
  await page.keyboard.press("Enter");
  await teamRow
    .locator("details[open]")
    .getByRole("button", { name: "Remover" })
    .click();
  const removalDialog = page.getByRole("dialog", { name: "Excluir equipe?" });
  await checkA11y(page, "I03.5 team removal confirmation");
  await mkdir(join(testInfo.outputDir, "i03.5"), { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await page.screenshot({
      path: join(testInfo.outputDir, "i03.5", `team-removal-${width}.png`),
      fullPage: true,
    });
  }
  await removalDialog
    .getByLabel("Justificativa *")
    .fill("Remover equipe de teste");
  await removalDialog.getByRole("button", { name: "Excluir equipe" }).click();
  await expect(
    page.getByText("Equipe removida permanentemente."),
  ).toBeVisible();
  await removalDialog.getByRole("button", { name: "Fechar" }).click();
  await expect(teamRow).toHaveCount(0);

  await page.goto(teamsPath);
  const collaboratorTeam = page
    .locator('[aria-label="Lista de equipes"] li')
    .filter({ hasText: "Estrelas FC" });
  await collaboratorTeam.getByRole("button", { name: "Remover" }).click();
  const collaboratorRemovalDialog = page.getByRole("dialog", {
    name: "Excluir equipe?",
  });
  await collaboratorRemovalDialog
    .getByLabel("Justificativa *")
    .fill("Remover equipe de teste");
  await collaboratorRemovalDialog
    .getByRole("button", { name: "Excluir equipe" })
    .click();
  await expect(
    page.getByText("Equipe removida permanentemente."),
  ).toBeVisible();
  await collaboratorRemovalDialog
    .getByRole("button", { name: "Fechar" })
    .click();

  await page.goto(categoriesPath);
  const emptyCategory = page
    .locator('[aria-label="Lista de categorias"] li')
    .filter({ hasText: "Sub-15" });
  await expect(emptyCategory).toContainText("0 equipes");
  await emptyCategory.getByRole("button", { name: "Remover" }).click();
  const emptyRemovalDialog = page.getByRole("dialog", {
    name: "Remover categoria?",
  });
  await emptyRemovalDialog
    .getByLabel("Justificativa *")
    .fill("Remover categoria vazia");
  await emptyRemovalDialog
    .getByRole("button", { name: "Confirmar remoção" })
    .click();
  await expect(
    page.getByText("Categoria removida permanentemente.", { exact: true }),
  ).toBeVisible();
  await emptyRemovalDialog.getByRole("button", { name: "Fechar" }).click();
  await expect(page.getByRole("heading", { name: "Sub-15" })).toHaveCount(0);

  const outsiderContext = await browser.newContext();
  const outsiderPage = await outsiderContext.newPage();
  await registerOrganizer(outsiderPage, outsiderEmail, outsiderPassword);
  await outsiderPage.goto(detailPath as string);
  await expect(
    outsiderPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await outsiderContext.close();
  await collaboratorContext.close();
  expect(directBackendRequests).toEqual([]);
  expect(championshipId).toMatch(/^[0-9a-f-]{36}$/i);
});

test("athlete registration, duplicate confirmation and MANAGE_ATHLETES use real APIs", async ({
  browser,
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const suffix = Date.now();
  const ownerEmail = `i042-owner-${suffix}@squadra.test`;
  const ownerPassword = "SquadraE2e!2026AthleteOwner";
  const collaboratorEmail = `i042-collaborator-${suffix}@squadra.test`;
  const collaboratorPassword = "SquadraE2e!2026AthleteCollaborator";
  const directBackendRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).port === "8081")
      directBackendRequests.push(request.url());
  });

  await registerOrganizer(page, ownerEmail, ownerPassword);
  const championshipName = `I04.2 Atletas ${suffix}`;
  await page.goto("/championships/new");
  await page.getByLabel("Nome do campeonato *").fill(championshipName);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailsLink = page.getByRole("link", {
    name: "Ver detalhes do campeonato",
  });
  const detailsPath = await detailsLink.getAttribute("href");
  expect(detailsPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
  await detailsLink.click();
  const athletesPath = `${detailsPath}/athletes`;

  const collaboratorContext = await browser.newContext();
  const collaboratorPage = await collaboratorContext.newPage();
  collaboratorPage.on("request", (request) => {
    if (new URL(request.url()).port === "8081")
      directBackendRequests.push(request.url());
  });
  await registerOrganizer(
    collaboratorPage,
    collaboratorEmail,
    collaboratorPassword,
  );
  const { details: accountMenu, identifier: collaboratorId } =
    await openAccountAndReadIdentifier(collaboratorPage, 390);
  await accountMenu.locator("summary").click();

  await page.goto(`${detailsPath}/collaborators/invite`);
  await page.getByLabel("Identificador Squadra *").fill(collaboratorId);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(
    page.getByText("Convite enviado", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.goto("/dashboard");
  await collaboratorPage.getByRole("link", { name: "Ver convite" }).click();
  await collaboratorPage
    .getByRole("button", { name: "Aceitar convite" })
    .click();
  await collaboratorPage
    .getByRole("link", { name: "Acessar campeonato" })
    .click();
  await expect(collaboratorPage).toHaveURL(new RegExp(`${detailsPath}$`));
  await collaboratorPage.goto(athletesPath);
  await expect(
    collaboratorPage.getByRole("heading", { name: "Atletas", exact: true }),
  ).toBeVisible();
  await expect(
    collaboratorPage.getByRole("link", { name: "Cadastrar atleta" }),
  ).toHaveCount(0);
  await collaboratorPage.goto("about:blank");
  await collaboratorPage.goto(`${athletesPath}/new`);
  await expect(collaboratorPage).toHaveURL(new RegExp(`${athletesPath}/new$`));
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura", { exact: true }),
  ).toBeVisible();

  await page.goto(`${detailsPath}/collaborators`);
  const memberCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: collaboratorId });
  const permissionsHref = await memberCard
    .getByRole("link", { name: "Editar permissões" })
    .getAttribute("href");
  expect(permissionsHref).not.toBeNull();
  const siteOrigin = new URL(page.url()).origin;
  await page.goto("about:blank");
  await page.goto(new URL(permissionsHref as string, siteOrigin).toString(), {
    waitUntil: "domcontentloaded",
  });
  await expect(page).toHaveURL(
    new RegExp(`${detailsPath}/collaborators/${collaboratorId}/permissions$`),
  );
  await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
  const manageAthletes = page.getByRole("checkbox", {
    name: /Gerenciar atletas e elencos/,
  });
  await expect(manageAthletes).toBeVisible();
  await manageAthletes.check();
  await page
    .getByLabel("Justificativa *")
    .fill("Autorizar administração de atletas");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    page.getByText("Permissões atualizadas.", { exact: true }),
  ).toBeVisible();

  await page.goto("/auth/logout");
  await login(page, { email: ownerEmail, password: ownerPassword });
  await collaboratorPage.goto("/auth/logout");
  await login(collaboratorPage, {
    email: collaboratorEmail,
    password: collaboratorPassword,
  });
  await collaboratorPage.goto(athletesPath);
  await expect(
    collaboratorPage.getByRole("link", { name: "Cadastrar atleta" }),
  ).toBeVisible();

  await mkdir(join(testInfo.outputDir, "i04.2"), { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await collaboratorPage.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(collaboratorPage, width);
    await checkA11y(collaboratorPage, `I04.2 athletes listing ${width}px`);
    await collaboratorPage.screenshot({
      path: join(testInfo.outputDir, "i04.2", `athletes-list-${width}.png`),
      fullPage: true,
    });
  }

  const athleteName = `Atleta E2E ${suffix}`;
  await collaboratorPage.setViewportSize({ width: 390, height: 844 });
  await collaboratorPage.goto(`${athletesPath}/new`);
  await expect(
    collaboratorPage.getByRole("heading", {
      name: "Cadastrar atleta",
      exact: true,
    }),
  ).toBeVisible();
  await checkA11y(collaboratorPage, "I04.2 athlete registration form");
  const fullName = collaboratorPage.getByLabel("Nome completo *");
  await tabUntilFocused(collaboratorPage, fullName);
  await fullName.fill(athleteName);
  await collaboratorPage
    .getByLabel("Justificativa *")
    .fill("Cadastro manual no campeonato");
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athlete-form-390.png"),
    fullPage: true,
  });
  await collaboratorPage.setViewportSize({ width: 1440, height: 900 });
  await expectNoHorizontalOverflow(collaboratorPage, 1440);
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athlete-form-1440.png"),
    fullPage: true,
  });
  await collaboratorPage
    .getByRole("button", { name: "Cadastrar atleta" })
    .click();
  await expect(
    collaboratorPage.getByText("Atleta cadastrada.", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.getByRole("link", { name: "Ver cadastro" }).click();
  await expect(
    collaboratorPage.getByRole("heading", { name: athleteName }),
  ).toBeVisible();
  await expect(
    collaboratorPage.getByText(
      "Sem vínculo ativo com equipe neste campeonato.",
    ),
  ).toBeVisible();
  await collaboratorPage.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(collaboratorPage, 390);
  await checkA11y(collaboratorPage, "I04.2 athlete details");
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athlete-details-390.png"),
    fullPage: true,
  });
  await collaboratorPage.setViewportSize({ width: 1440, height: 900 });
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athlete-details-1440.png"),
    fullPage: true,
  });

  await collaboratorPage.setViewportSize({ width: 390, height: 844 });
  await collaboratorPage.goto(`${athletesPath}/new`);
  await expect(
    collaboratorPage.getByRole("heading", {
      name: "Cadastrar atleta",
      exact: true,
    }),
  ).toBeVisible();
  await collaboratorPage.getByLabel("Nome completo *").fill(athleteName);
  await collaboratorPage
    .getByLabel("Justificativa *")
    .fill("Revisão de nome equivalente");
  await collaboratorPage
    .getByRole("button", { name: "Cadastrar atleta" })
    .click();
  await expect(
    collaboratorPage.getByRole("alert", {
      name: "Possível cadastro duplicado",
    }),
  ).toContainText(
    "Encontramos uma atleta com nome equivalente neste campeonato.",
  );
  await expect(
    collaboratorPage.getByRole("link", { name: "Utilizar cadastro existente" }),
  ).toBeVisible();
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athlete-duplicate-390.png"),
    fullPage: true,
  });
  await checkA11y(collaboratorPage, "I04.2 potential duplicate confirmation");
  await collaboratorPage
    .getByRole("button", { name: "Confirmar que é outra atleta" })
    .click();
  await expect(
    collaboratorPage.getByText("Atleta cadastrada.", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.getByRole("link", { name: "Ver cadastro" }).click();
  await expect(collaboratorPage).toHaveURL(
    new RegExp(`${detailsPath}/athletes/[0-9a-f-]{36}$`, "i"),
  );
  const secondAthletePath = collaboratorPage.url();
  const secondAthleteId = secondAthletePath.split("/").at(-1) as string;
  expect(secondAthleteId).toMatch(/^[0-9a-f-]{36}$/i);

  await collaboratorPage.goto(athletesPath);
  await expect(
    collaboratorPage.getByRole("link", { name: athleteName, exact: true }),
  ).toHaveCount(2);
  await collaboratorPage.setViewportSize({ width: 390, height: 844 });
  await checkA11y(collaboratorPage, "I04.2 populated athlete listing mobile");
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athletes-list-populated-390.png"),
    fullPage: true,
  });
  await collaboratorPage.setViewportSize({ width: 1440, height: 900 });
  await checkA11y(collaboratorPage, "I04.2 populated athlete listing desktop");
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athletes-list-populated-1440.png"),
    fullPage: true,
  });

  await collaboratorPage.goto("/auth/logout");
  await login(collaboratorPage, {
    email: collaboratorEmail,
    password: collaboratorPassword,
  });
  await collaboratorPage.goto(athletesPath);
  const search = collaboratorPage.getByLabel("Buscar atleta");
  await tabUntilFocused(collaboratorPage, search);
  await search.fill(athleteName);
  await collaboratorPage.keyboard.press("Enter");
  const matchingLinks = collaboratorPage.getByRole("link", {
    name: athleteName,
    exact: true,
  });
  await expect(matchingLinks).toHaveCount(2);
  await matchingLinks.first().click();
  await expect(collaboratorPage).toHaveURL(
    new RegExp(`${detailsPath}/athletes/[0-9a-f-]{36}$`, "i"),
  );
  const firstAthletePath = collaboratorPage.url();
  const editPath = `${firstAthletePath}/edit`;
  const concurrentContext = await browser.newContext();
  const concurrentPage = await concurrentContext.newPage();
  await login(concurrentPage, {
    email: collaboratorEmail,
    password: collaboratorPassword,
  });
  await concurrentPage.goto(editPath);
  await collaboratorPage.goto(editPath);
  const editedName = `${athleteName} Editada`;
  await collaboratorPage.getByLabel("Nome completo *").fill(editedName);
  await collaboratorPage
    .getByLabel("Justificativa *")
    .fill("Corrigir nome cadastrado");
  await collaboratorPage
    .getByRole("button", { name: "Salvar alterações" })
    .click();
  await expect(
    collaboratorPage.getByText("Cadastro atualizado.", { exact: true }),
  ).toBeVisible();
  const staleName = `${athleteName} Concorrente`;
  await concurrentPage.getByLabel("Nome completo *").fill(staleName);
  await concurrentPage
    .getByLabel("Justificativa *")
    .fill("Resolver alteração concorrente");
  await concurrentPage
    .getByRole("button", { name: "Salvar alterações" })
    .click();
  await expect(
    concurrentPage
      .locator('[role="alert"]')
      .filter({ hasText: "O cadastro foi alterado por outra pessoa" }),
  ).toHaveCount(1);
  await expect(concurrentPage.getByLabel("Nome completo *")).toHaveValue(
    staleName,
  );
  await concurrentPage
    .getByRole("button", { name: "Manter minha edição e usar a versão atual" })
    .click();
  await concurrentPage
    .getByRole("button", { name: "Salvar alterações" })
    .click();
  await expect(
    concurrentPage.getByText("Cadastro atualizado.", { exact: true }),
  ).toBeVisible();
  await concurrentContext.close();

  await collaboratorPage.goto("/auth/logout");
  await login(collaboratorPage, {
    email: collaboratorEmail,
    password: collaboratorPassword,
  });
  await collaboratorPage.goto(firstAthletePath);
  await collaboratorPage.getByRole("button", { name: "Excluir" }).click();
  await collaboratorPage.setViewportSize({ width: 390, height: 844 });
  const removalDialog = collaboratorPage.getByRole("dialog", {
    name: "Excluir atleta?",
  });
  await checkA11y(collaboratorPage, "I04.2 athlete deletion confirmation");
  await collaboratorPage.screenshot({
    path: join(testInfo.outputDir, "i04.2", "athlete-removal-390.png"),
    fullPage: true,
  });
  await removalDialog
    .getByLabel("Justificativa *")
    .fill("Excluir cadastro manual de teste");
  const removeButton = removalDialog.getByRole("button", {
    name: "Confirmar exclusão",
  });
  await tabUntilFocused(collaboratorPage, removeButton);
  await collaboratorPage.keyboard.press("Enter");
  await expect(removalDialog.getByRole("status")).toContainText(
    "Atleta excluída permanentemente.",
  );
  await removalDialog.getByRole("button", { name: "Fechar" }).click();
  await expect(collaboratorPage).toHaveURL(athletesPath);
  await expect(
    collaboratorPage.getByRole("link", { name: athleteName, exact: true }),
  ).toHaveCount(1);
  await expect(
    collaboratorPage.getByRole("link", { name: staleName, exact: true }),
  ).toHaveCount(0);

  await page.goto("/auth/logout");
  await login(page, { email: ownerEmail, password: ownerPassword });
  await page.goto(`${detailsPath}/collaborators/${collaboratorId}/permissions`);
  await page
    .getByRole("checkbox", { name: /Gerenciar atletas e elencos/ })
    .uncheck();
  await page
    .getByLabel("Justificativa *")
    .fill("Revogar administração de atletas");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    page.getByText("Permissões atualizadas.", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.goto(`${athletesPath}/new`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura", { exact: true }),
  ).toBeVisible();
  await expect(
    collaboratorPage.getByRole("button", { name: "Cadastrar atleta" }),
  ).toHaveCount(0);
  await collaboratorPage.goto(`${athletesPath}/${secondAthleteId}/edit`);
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura", { exact: true }),
  ).toBeVisible();

  const outsiderContext = await browser.newContext();
  const outsiderPage = await outsiderContext.newPage();
  await registerOrganizer(
    outsiderPage,
    `i042-outsider-${suffix}@squadra.test`,
    "SquadraE2e!2026AthleteOutsider",
  );
  await outsiderPage.goto(`${athletesPath}/${secondAthleteId}`);
  await expect(
    outsiderPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await outsiderContext.close();
  await collaboratorContext.close();
  expect(directBackendRequests).toEqual([]);
});

test("I04.4 roster UI supports category rules, shirts, transfer and history", async ({
  browser,
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const suffix = Date.now();
  const ownerEmail = `i044-owner-${suffix}@squadra.test`;
  const ownerPassword = "SquadraE2e!2026RosterOwner";
  const directBackendRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).port === "8081")
      directBackendRequests.push(request.url());
  });
  await registerOrganizer(page, ownerEmail, ownerPassword);
  await page.goto("/championships/new");
  await page.getByLabel("Nome do campeonato *").fill(`I04.4 Roster ${suffix}`);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailsPath = await page
    .getByRole("link", { name: "Ver detalhes do campeonato" })
    .getAttribute("href");
  expect(detailsPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);
  const teamsPath = `${detailsPath}/teams`;

  async function createCategory(name: string) {
    await page.goto(`${detailsPath}/categories/new`);
    await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
    await page.getByLabel("Nome da categoria").fill(name);
    await page.getByLabel("Justificativa *").fill(`Criar categoria ${name}`);
    await page.getByRole("button", { name: "Criar categoria" }).click();
    await page.getByRole("link", { name: "Ver categorias" }).click();
    const href = await page
      .locator("li")
      .filter({ hasText: name })
      .getByRole("link", { name: "Editar" })
      .getAttribute("href");
    return (href as string).split("/").at(-2) as string;
  }

  async function createTeam(categoryId: string, name: string) {
    await page.goto(`${teamsPath}/new?categoryId=${categoryId}`);
    await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
    await page.getByLabel(/Nome da equipe/).fill(name);
    await page.getByLabel("Justificativa *").fill(`Cadastrar ${name}`);
    await page.getByRole("button", { name: "Criar equipe" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Equipe cadastrada." }),
    ).toContainText("Equipe cadastrada.");
    await page.getByRole("link", { name: "Ver equipes" }).click();
    const rosterHref = await page
      .getByRole("link", { name, exact: true })
      .getAttribute("href");
    expect(rosterHref).not.toBeNull();
    return rosterHref as string;
  }

  const categoryA = await createCategory(`Sub-15 ${suffix}`);
  const categoryB = await createCategory(`Sub-17 ${suffix}`);
  await page.goto("/auth/logout");
  await login(page, { email: ownerEmail, password: ownerPassword });
  const teamAName = `Panteras ${suffix}`;
  const teamBName = `Estrelas ${suffix}`;
  const teamCName = `Águias ${suffix}`;
  const rosterA = await createTeam(categoryA, teamAName);
  const rosterB = await createTeam(categoryA, teamBName);
  const rosterC = await createTeam(categoryB, teamCName);

  const athleteName = `Atleta do Elenco ${suffix}`;
  await page.goto(`${rosterA}/add`);
  const createAndAddForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Cadastrar e adicionar atleta" }),
  });
  await createAndAddForm.getByLabel("Nome completo").fill(athleteName);
  await createAndAddForm.getByLabel(/Número da camisa/).fill("0");
  await createAndAddForm
    .getByLabel("Justificativa")
    .fill("Cadastro e associação atômicos");
  const atomicSubmit = page.getByRole("button", {
    name: "Cadastrar e adicionar",
  });
  await tabUntilFocused(page, atomicSubmit);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${rosterA}$`));
  await expect(page.getByText("Camisa 0", { exact: true })).toBeVisible();
  await expect(page.getByText("Elenco atual · 1 atleta")).toBeVisible();
  const athleteRow = page
    .locator('ul[aria-label="Atletas ativas no elenco"] > li')
    .filter({ hasText: athleteName });
  const editHref = await athleteRow
    .getByRole("link", { name: "Camisa" })
    .getAttribute("href");
  const originalMembershipId = (editHref as string).split("/").at(-2);
  const detailsHref = await athleteRow
    .getByRole("link", { name: athleteName, exact: true })
    .getAttribute("href");
  const athleteId = (detailsHref as string).split("/").at(-1);

  const screenshots = join(testInfo.outputDir, "i04.4");
  await mkdir(screenshots, { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await checkA11y(page, `I04.4 populated roster ${width}px`);
    await page.screenshot({
      path: join(screenshots, `roster-populated-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // The duplicate warning can route the organizer to the existing registration,
  // which may then be associated in a different category.
  await page.goto(`${rosterC}/add`);
  const duplicateCreateForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Cadastrar e adicionar atleta" }),
  });
  await duplicateCreateForm.getByLabel("Nome completo").fill(athleteName);
  await duplicateCreateForm.getByLabel(/Número da camisa/).fill("0");
  await duplicateCreateForm
    .getByLabel("Justificativa")
    .fill("Adicionar em outra categoria");
  await page.getByRole("button", { name: "Cadastrar e adicionar" }).click();
  await expect(
    page.getByRole("heading", { name: "Possível cadastro duplicado" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Utilizar cadastro existente" }).click();
  const addExistingForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Adicionar atleta cadastrada" }),
  });
  await addExistingForm
    .getByLabel("Justificativa")
    .fill("Reutilizar cadastro na categoria seguinte");
  await addExistingForm
    .getByRole("button", { name: "Adicionar ao elenco" })
    .click();
  await expect(page).toHaveURL(new RegExp(`${rosterC}$`));

  await page.goto(`${rosterB}/add?athleteId=${athleteId}`);
  const duplicateCategoryForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Adicionar atleta cadastrada" }),
  });
  await duplicateCategoryForm
    .getByLabel("Justificativa")
    .fill("Tentativa de segundo vínculo na categoria");
  await duplicateCategoryForm
    .getByRole("button", { name: "Adicionar ao elenco" })
    .click();
  await expect(duplicateCategoryForm.getByRole("alert")).toContainText(
    "já pertence a uma equipe desta categoria",
  );

  const reserveName = `Reserva ${suffix}`;
  await page.goto(`${rosterA}/add`);
  const reserveCreateForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Cadastrar e adicionar atleta" }),
  });
  await reserveCreateForm.getByLabel("Nome completo").fill(reserveName);
  await reserveCreateForm.getByLabel(/Número da camisa/).fill("0");
  await reserveCreateForm
    .getByLabel("Justificativa")
    .fill("Teste de camisa duplicada");
  await page.getByRole("button", { name: "Cadastrar e adicionar" }).click();
  await expect(reserveCreateForm.getByRole("alert")).toContainText(
    "já está atribuído",
  );
  await expect(reserveCreateForm.getByLabel("Nome completo")).toHaveValue(
    reserveName,
  );
  await reserveCreateForm.getByLabel(/Número da camisa/).fill("1");
  await page.getByRole("button", { name: "Cadastrar e adicionar" }).click();
  await expect(page).toHaveURL(new RegExp(`${rosterA}$`));

  await page.goto(editHref as string);
  await page.getByLabel(/Número da camisa/).fill("7");
  await page.getByLabel(/Justificativa/).fill("Atualizar camisa");
  await page.getByRole("button", { name: "Salvar camisa" }).click();
  await expect(page).toHaveURL(new RegExp(`${rosterA}$`));
  const rowAfterEdit = page
    .locator('ul[aria-label="Atletas ativas no elenco"] > li')
    .filter({ hasText: athleteName });
  const clearHref = await rowAfterEdit
    .getByRole("link", { name: "Camisa" })
    .getAttribute("href");
  await page.goto(clearHref as string);
  await page.getByLabel(/Número da camisa/).fill("");
  await page.getByLabel(/Justificativa/).fill("Remover número da camisa");
  await page.getByRole("button", { name: "Salvar camisa" }).click();
  await expect(page.getByText("Sem número", { exact: true })).toBeVisible();

  const rowBeforeTransfer = page
    .locator('ul[aria-label="Atletas ativas no elenco"] > li')
    .filter({ hasText: athleteName });
  await rowBeforeTransfer.getByRole("link", { name: "Transferir" }).click();
  await page
    .getByLabel("Equipe de destino *")
    .selectOption({ label: teamBName });
  await page.getByLabel(/Número da camisa/).fill("4");
  await page.getByLabel(/Justificativa/).fill("Transferir dentro da categoria");
  await page.getByRole("button", { name: "Confirmar transferência" }).click();
  await expect(page).toHaveURL(new RegExp(`${rosterB}$`));
  const movedRow = page
    .locator('ul[aria-label="Atletas ativas no elenco"] > li')
    .filter({ hasText: athleteName });
  const movedEditHref = await movedRow
    .getByRole("link", { name: "Camisa" })
    .getAttribute("href");
  const movedMembershipId = (movedEditHref as string).split("/").at(-2);
  expect(movedMembershipId).not.toBe(originalMembershipId);
  await page.goto(rosterA);
  await expect(
    page.getByRole("link", { name: athleteName, exact: true }),
  ).toHaveCount(0);
  await page.goto(rosterB);
  const movedActiveRow = page
    .locator('ul[aria-label="Atletas ativas no elenco"] > li')
    .filter({ hasText: athleteName });
  await movedActiveRow.getByRole("button", { name: "Remover" }).click();
  const removalDialog = page.getByRole("dialog", {
    name: "Remover atleta do elenco?",
  });
  await removalDialog
    .getByLabel(/Justificativa/)
    .fill("Encerrar associação ativa");
  await removalDialog
    .getByRole("button", { name: "Remover do elenco" })
    .click();
  await expect(removalDialog).toBeHidden();
  await page.goto(detailsHref as string);
  await expect(
    page.getByRole("link", { name: teamCName, exact: true }),
  ).toBeVisible();

  await page.goto(`${rosterB}/add?athleteId=${athleteId}`);
  const reassociateForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Adicionar atleta cadastrada" }),
  });
  await reassociateForm.getByLabel(/Número da camisa/).fill("2");
  await reassociateForm
    .getByLabel("Justificativa")
    .fill("Criar novo período de participação");
  await reassociateForm
    .getByRole("button", { name: "Adicionar ao elenco" })
    .click();
  await expect(page).toHaveURL(new RegExp(`${rosterB}$`));
  const reassociatedRow = page
    .locator('ul[aria-label="Atletas ativas no elenco"] > li')
    .filter({ hasText: athleteName });
  const reassociatedHref = await reassociatedRow
    .getByRole("link", { name: "Camisa" })
    .getAttribute("href");
  expect((reassociatedHref as string).split("/").at(-2)).not.toBe(
    movedMembershipId,
  );

  async function removeFromRoster(
    rosterPath: string,
    name: string,
    reason: string,
  ) {
    await page.goto(rosterPath);
    const row = page
      .locator('ul[aria-label="Atletas ativas no elenco"] > li')
      .filter({ hasText: name });
    await row.getByRole("button", { name: "Remover" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Remover atleta do elenco?",
    });
    await dialog.getByLabel(/Justificativa/).fill(reason);
    await dialog.getByRole("button", { name: "Remover do elenco" }).click();
    await expect(dialog).toBeHidden();
  }

  await removeFromRoster(
    rosterB,
    athleteName,
    "Encerrar reassociação de teste",
  );
  await removeFromRoster(
    rosterC,
    athleteName,
    "Encerrar participação na categoria",
  );
  await page.goto(detailsHref as string);
  await expect(
    page.getByText("Sem vínculo ativo com equipe neste campeonato."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Excluir" }).click();
  const athleteRemoval = page.getByRole("dialog", { name: "Excluir atleta?" });
  await athleteRemoval
    .getByLabel("Justificativa *")
    .fill("Testar dependências históricas de roster");
  await athleteRemoval
    .getByRole("button", { name: "Confirmar exclusão" })
    .click();
  await expect(athleteRemoval.getByRole("alert")).toContainText(
    "não pode ser excluída",
  );

  await page.goto(rosterB);
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page, width);
    await checkA11y(page, `I04.4 empty roster ${width}px`);
    await page.screenshot({
      path: join(screenshots, `roster-empty-${width}.png`),
      fullPage: true,
    });
  }

  const collaboratorContext = await browser.newContext();
  const collaboratorPage = await collaboratorContext.newPage();
  collaboratorPage.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      directBackendRequests.push(request.url());
    }
  });
  const collaboratorEmail = `i044-collaborator-${suffix}@squadra.test`;
  const collaboratorPassword = "SquadraE2e!2026RosterCollaborator";
  await registerOrganizer(
    collaboratorPage,
    collaboratorEmail,
    collaboratorPassword,
  );
  const { details: accountMenu, identifier: collaboratorId } =
    await openAccountAndReadIdentifier(collaboratorPage, 390);
  await accountMenu.locator("summary").click();
  await page.goto("/auth/logout");
  await login(page, { email: ownerEmail, password: ownerPassword });
  await page.goto(`${detailsPath}/collaborators/invite`);
  await page.getByLabel("Identificador Squadra *").fill(collaboratorId);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(
    page.getByText("Convite enviado", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.goto("/dashboard");
  await collaboratorPage.getByRole("link", { name: "Ver convite" }).click();
  await collaboratorPage
    .getByRole("button", { name: "Aceitar convite" })
    .click();
  await collaboratorPage
    .getByRole("link", { name: "Acessar campeonato" })
    .click();
  await collaboratorPage.goto(rosterB);
  await expect(
    collaboratorPage.getByRole("link", { name: "Adicionar atleta" }),
  ).toHaveCount(0);
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura"),
  ).toBeVisible();

  await page.goto(`${detailsPath}/collaborators`);
  const memberCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: collaboratorId });
  const permissionHref = await memberCard
    .getByRole("link", { name: "Editar permissões" })
    .getAttribute("href");
  await page.goto(permissionHref as string, { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { name: "Editar permissões" }),
  ).toBeVisible();
  await page
    .getByRole("checkbox", { name: /Gerenciar atletas e elencos/ })
    .check();
  await page
    .getByLabel("Justificativa *")
    .fill("Permitir administração de elenco");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    page.getByText("Permissões atualizadas.", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.goto("/auth/logout");
  await login(collaboratorPage, {
    email: collaboratorEmail,
    password: collaboratorPassword,
  });
  await collaboratorPage.goto(rosterB);
  await expect(
    collaboratorPage.getByRole("link", { name: "Adicionar atleta" }),
  ).toBeVisible();

  await page.goto("/auth/logout");
  await login(page, { email: ownerEmail, password: ownerPassword });
  await page.goto(`${detailsPath}/collaborators/${collaboratorId}/permissions`);
  await page
    .getByRole("checkbox", { name: /Gerenciar atletas e elencos/ })
    .uncheck();
  await page
    .getByLabel("Justificativa *")
    .fill("Revogar administração de elenco");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    page.getByText("Permissões atualizadas.", { exact: true }),
  ).toBeVisible();
  await collaboratorPage.goto("/auth/logout");
  await login(collaboratorPage, {
    email: collaboratorEmail,
    password: collaboratorPassword,
  });
  await collaboratorPage.goto(`${rosterB}/add`);
  await expect(
    collaboratorPage.getByText("Acesso somente para leitura"),
  ).toBeVisible();
  await expect(
    collaboratorPage.getByRole("button", { name: "Adicionar ao elenco" }),
  ).toHaveCount(0);
  await collaboratorContext.close();

  const outsiderContext = await browser.newContext();
  const outsiderPage = await outsiderContext.newPage();
  outsiderPage.on("request", (request) => {
    if (new URL(request.url()).port === "8081") {
      directBackendRequests.push(request.url());
    }
  });
  await registerOrganizer(
    outsiderPage,
    `i044-outsider-${suffix}@squadra.test`,
    "SquadraE2e!2026RosterOutsider",
  );
  await outsiderPage.goto(rosterB);
  await expect(
    outsiderPage.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await outsiderContext.close();
  expect(directBackendRequests).toEqual([]);
});

test("adult athlete public disclosure authorization is explicit, private and revocable", async ({
  browser,
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const suffix = Date.now();
  const ownerEmail = `i045-authorization-${suffix}@squadra.test`;
  const ownerPassword = "SquadraE2e!2026Authorization";
  await registerOrganizer(page, ownerEmail, ownerPassword);

  await page.goto("/championships/new");
  await page
    .getByLabel("Nome do campeonato *")
    .fill(`I04.5 Privacidade ${suffix}`);
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  const detailsLink = page.getByRole("link", {
    name: "Ver detalhes do campeonato",
  });
  const detailsPath = await detailsLink.getAttribute("href");
  expect(detailsPath).toMatch(/^\/championships\/[0-9a-f-]{36}$/i);

  const athleteName = `Atleta adulta sintética ${suffix}`;
  await page.goto(`${detailsPath}/athletes/new`);
  await page.getByLabel("Nome completo *").fill(athleteName);
  await page
    .getByLabel("Justificativa *")
    .fill("Cadastro sintético de validação");
  await page.getByRole("button", { name: "Cadastrar atleta" }).click();
  await expect(
    page.getByText("Atleta cadastrada.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ver cadastro" }).click();
  await expect(page.getByRole("heading", { name: athleteName })).toBeVisible();
  const athleteDetailsPath = page.url();
  await expect(
    page.getByText(
      "Não há autorização registrada. O cadastro permanece privado e não é publicado.",
      { exact: true },
    ),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page, 390);
  await checkA11y(page, "I04.5 private athlete details mobile");
  await mkdir(join(testInfo.outputDir, "i04.5"), { recursive: true });
  await page.screenshot({
    path: join(testInfo.outputDir, "i04.5", "authorization-private-390.png"),
    fullPage: true,
  });

  const concurrentContext = await browser.newContext();
  const concurrentPage = await concurrentContext.newPage();
  await login(concurrentPage, { email: ownerEmail, password: ownerPassword });
  await concurrentPage.goto(`${athleteDetailsPath}/edit`);
  await concurrentPage
    .getByLabel("Nome completo *")
    .fill(`${athleteName} Silva`);
  await concurrentPage
    .getByLabel("Justificativa *")
    .fill("Correção concorrente do nome sintético");
  await concurrentPage
    .getByRole("button", { name: "Salvar alterações" })
    .click();
  await expect(
    concurrentPage.getByText("Cadastro atualizado.", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Registrar autorização" }).click();
  const grantDialog = page.getByRole("dialog", {
    name: "Registrar autorização?",
  });
  await expect(grantDialog).toBeVisible();
  const adultAttestation = grantDialog.getByLabel(
    "Confirmo que esta atleta é adulta e elegível para esta autorização.",
  );
  const authorizationAttestation = grantDialog.getByLabel(
    "Confirmo que a autorização para divulgar o nome e os números de camisa foi obtida.",
  );
  await tabUntilFocused(page, adultAttestation);
  await adultAttestation.check();
  await authorizationAttestation.check();
  await grantDialog
    .getByLabel("Justificativa *")
    .fill("Autorização expressa confirmada para divulgação futura");
  await grantDialog
    .getByRole("button", { name: "Confirmar autorização" })
    .click();
  await expect(grantDialog.getByRole("alert")).toContainText(
    "O cadastro foi alterado",
  );
  await expect(grantDialog.getByLabel("Justificativa *")).toHaveValue(
    "Autorização expressa confirmada para divulgação futura",
  );
  await grantDialog
    .getByRole("button", { name: "Revisar versão atual" })
    .click();
  await expect(
    grantDialog.getByText(/Estado atual: sem autorização/),
  ).toBeVisible();
  await expect(adultAttestation).toBeChecked();
  await expect(authorizationAttestation).toBeChecked();
  await checkA11y(
    page,
    "I04.5 adult eligibility and authorization confirmation",
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectNoHorizontalOverflow(page, 1440);
  await checkA11y(page, "I04.5 adult eligibility and authorization desktop");
  await page.screenshot({
    path: join(testInfo.outputDir, "i04.5", "authorization-grant-1440.png"),
    fullPage: true,
  });
  await grantDialog
    .getByRole("button", { name: "Confirmar autorização" })
    .click();
  await expect(
    page.getByText(
      "Há autorização registrada para uso futuro do nome e dos números de camisa.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole("status")
      .getByText(
        "Autorização registrada para uso futuro. Nada foi publicado.",
        { exact: true },
      ),
  ).toBeVisible();
  await expect(
    page.getByText("Não há página pública de atletas nesta etapa."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Revogar autorização" }).click();
  const revokeDialog = page.getByRole("dialog", {
    name: "Revogar autorização?",
  });
  await expect(revokeDialog).toBeVisible();
  await revokeDialog
    .getByLabel("Justificativa *")
    .fill("Pedido de revogação registrado");
  await revokeDialog
    .getByRole("button", { name: "Confirmar revogação" })
    .click();
  await expect(
    page.getByText(
      "Não há autorização registrada. O cadastro permanece privado e não é publicado.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole("status")
      .getByText("Autorização revogada. Nada foi publicado.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Registrar autorização" }),
  ).toBeVisible();
  await concurrentContext.close();
});
