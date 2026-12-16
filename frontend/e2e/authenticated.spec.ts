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
  await page.locator("#username").fill(credentials.email);
  await page.locator("#password").fill(credentials.password);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Meus campeonatos" }),
  ).toBeVisible();
}

async function checkA11y(page: Page, context: string) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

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
    page.getByRole("heading", { name: "Meus campeonatos" }),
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
  expect(sessionCookies.some((cookie) => cookie.httpOnly)).toBeTruthy();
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
  const championshipName = `E2E Cup ${Date.now()}`;
  await page.getByLabel("Nome do campeonato *").fill(championshipName);
  await page.getByLabel("Data inicial (opcional)").fill("2026-06-01");
  await page.getByRole("button", { name: "Criar campeonato" }).click();
  await expect(page.locator("#championship-start-date-error")).toHaveText(
    "Informe as duas datas ou deixe ambas em branco.",
  );
  await expect(page.locator("#championship-end-date-error")).toHaveText(
    "Informe as duas datas ou deixe ambas em branco.",
  );
  await page.getByLabel("Data inicial (opcional)").fill("");
  await page.getByRole("button", { name: "Criar campeonato" }).click();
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
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("heading", { name: /Updated$/ })).toBeVisible();

  await concurrentPage
    .getByLabel("Nome do campeonato *")
    .fill("Stale overwrite");
  await concurrentPage
    .getByRole("button", { name: "Salvar alterações" })
    .click();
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
  const logoutLink = page.getByRole("link", { name: "Sair da conta" });
  await expect(logoutLink).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(logoutLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/($|login)/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("organizer session expires and protected details stay inaccessible", async ({
  page,
}) => {
  await login(page);
  await page.waitForTimeout(62_000);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
