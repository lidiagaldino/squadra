import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const webPort = new URL(baseURL).port || "3000";
const oidcIssuer =
  process.env.SQUADRA_E2E_OIDC_ISSUER ??
  "http://localhost:8180/realms/squadra-e2e";
const sessionDuration =
  process.env.SQUADRA_E2E_SESSION_DURATION_SECONDS ?? "60";
const mavenRepo = process.env.SQUADRA_MAVEN_REPO_LOCAL;
const mavenRepoArgument = mavenRepo ? `-Dmaven.repo.local=${mavenRepo}` : "";
const mavenOfflineArgument =
  process.env.SQUADRA_E2E_MAVEN_OFFLINE === "true" ? "-o " : "";
const e2eRunId = process.env.SQUADRA_E2E_RUN_ID ?? "raw-playwright";

const sharedE2eEnvironment = {
  SQUADRA_E2E: "true",
  SQUADRA_E2E_RUN_ID: e2eRunId,
  SQUADRA_PERF_K6: process.env.SQUADRA_PERF_K6 ?? "",
  SQUADRA_E2E_OIDC_ISSUER: oidcIssuer,
  SQUADRA_E2E_SESSION_DURATION_SECONDS: sessionDuration,
  NODE_OPTIONS: "--dns-result-order=ipv4first",
  AUTH0_DOMAIN: oidcIssuer,
  AUTH0_CLIENT_ID: "squadra-e2e-web",
  AUTH0_CLIENT_SECRET: "e2e-only-client-secret-never-use-in-production",
  AUTH0_SECRET: "squadra-e2e-session-secret-32-bytes-minimum-2026",
  APP_BASE_URL: baseURL,
  SQUADRA_API_AUDIENCE: "https://api.squadra.test",
  SQUADRA_API_URL: "http://127.0.0.1:8081",
  OTEL_SERVICE_NAME: "squadra-web",
  OTEL_RESOURCE_ATTRIBUTES: "deployment.environment.name=e2e",
  OTEL_EXPORTER_OTLP_ENDPOINT: `https://localhost:${process.env.SQUADRA_E2E_OTEL_HTTP_PORT ?? "4322"}`,
  OTEL_EXPORTER_OTLP_PROTOCOL: "http/protobuf",
  OTEL_EXPORTER_OTLP_HEADERS: process.env.SQUADRA_E2E_OTEL_AUTH_HEADER ?? "",
  OTEL_TRACES_SAMPLER: "parentbased_traceidratio",
  OTEL_TRACES_SAMPLER_ARG: "1.0",
  OTEL_METRIC_EXPORT_INTERVAL: "5000",
  NODE_EXTRA_CA_CERTS: process.env.SQUADRA_E2E_OTEL_CA_CERT ?? "",
  NEXT_TELEMETRY_DISABLED: "1",
};

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [
        ["github"],
        ["html", { outputFolder: "playwright-report", open: "never" }],
      ]
    : [
        ["list"],
        ["html", { outputFolder: "playwright-report", open: "never" }],
      ],
  outputDir: "test-results",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 900 },
      },
    },
  ],
  webServer: [
    {
      command: `../backend/mvnw ${mavenOfflineArgument}${mavenRepoArgument} -B -f ../backend/pom.xml quarkus:dev -DskipTests`,
      url: "http://127.0.0.1:8081/q/health/ready",
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      env: {
        ...sharedE2eEnvironment,
        QUARKUS_HTTP_HOST: "127.0.0.1",
        QUARKUS_OTEL_ENABLED: "true",
        QUARKUS_OTEL_TRACES_ENABLED: "true",
        QUARKUS_OTEL_TRACES_SAMPLER: "parentbased_traceidratio",
        QUARKUS_OTEL_TRACES_SAMPLER_ARG: "1.0",
        QUARKUS_OTEL_METRIC_EXPORT_INTERVAL: "5000ms",
        QUARKUS_OTEL_INSTRUMENT_VERTX_HTTP: "true",
        QUARKUS_OTEL_INSTRUMENT_REST: "true",
        QUARKUS_OTEL_INSTRUMENT_VERTX_SQL_CLIENT: "true",
        JAVA_TOOL_OPTIONS: "-Djava.net.preferIPv4Stack=true",
        OTEL_SERVICE_NAME: "squadra-api",
        OTEL_EXPORTER_OTLP_ENDPOINT: `https://localhost:${process.env.SQUADRA_E2E_OTEL_HTTP_PORT ?? "4322"}`,
        OTEL_EXPORTER_OTLP_PROTOCOL: "http/protobuf",
        OTEL_EXPORTER_OTLP_HEADERS:
          process.env.SQUADRA_E2E_OTEL_AUTH_HEADER ?? "",
        OTEL_EXPORTER_OTLP_CERTIFICATE:
          process.env.SQUADRA_E2E_OTEL_CA_CERT ?? "",
        QUARKUS_OTEL_EXPORTER_OTLP_TRUST_CERT_CERTS:
          process.env.SQUADRA_E2E_OTEL_CA_CERT ?? "",
        DB_USERNAME: "squadra_e2e",
        DB_PASSWORD: "e2e-only-database-password",
        DB_REACTIVE_URL: `postgresql://localhost:${process.env.SQUADRA_E2E_DB_PORT ?? "55435"}/squadra_e2e`,
        DB_JDBC_URL: `jdbc:postgresql://localhost:${process.env.SQUADRA_E2E_DB_PORT ?? "55435"}/squadra_e2e`,
        OIDC_ISSUER: oidcIssuer,
        OIDC_AUDIENCE: "https://api.squadra.test",
      },
    },
    {
      command: `pnpm dev --hostname 0.0.0.0 --port ${webPort}`,
      url: baseURL,
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      env: sharedE2eEnvironment,
    },
  ],
});
