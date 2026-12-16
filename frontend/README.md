# Squadra web application

The Next.js App Router application provides the public landing page and the
authenticated organizer experience for championship listing, creation,
details, and editing. Browser requests to Quarkus are prohibited: backend API
calls run only on the Next.js server and use the server-held OIDC access token.

## Requirements

- Node.js 26.15.0 LTS, as specified in the root `.nvmrc` file.
- pnpm 12.27.0, pinned in `package.json`.
- Quarkus is available at `http://localhost:8081`.
- Auth0 is configured for real local development; automated browser tests use a
  disposable Keycloak realm instead.

## Run locally

From the repository root, select the pinned Node.js version:

```sh
nvm use
npm install --global pnpm@12.27.0
```

Then run these commands from `frontend/`:

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Before starting the app, set the Auth0 and API values in `.env.local`:

- `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, and `AUTH0_CLIENT_SECRET` from the
  approved Auth0 Regular Web Application.
- `AUTH0_SECRET` as a randomly generated 32-byte hex value.
- `APP_BASE_URL=http://localhost:3000`.
- `SQUADRA_API_AUDIENCE` to the same API identifier configured as backend
  `OIDC_AUDIENCE`.
- `SQUADRA_API_URL=http://localhost:8081`.
- Backend `OIDC_ISSUER` must exactly match the issuer URL published by Auth0,
  including its trailing slash; `OIDC_AUDIENCE` is the Auth0 API identifier.

Configure a Regular Web Application with Authorization Code + PKCE (S256),
RS256-signed API access tokens, callback `http://localhost:3000/auth/callback`,
logout URL `http://localhost:3000`, and web origin `http://localhost:3000`.
Auth0-hosted Universal Login handles registration, login, password recovery,
and logout. Do not place secrets in browser-exposed `NEXT_PUBLIC_*` variables
or commit `.env.local`.

Open `http://localhost:3000`. Protected organizer routes require a valid
server-side session and Quarkus-validated access token. The Auth0 SDK access
token endpoint is disabled; session cookies are HttpOnly.

The Next.js server reads `SQUADRA_API_URL`. The web application exports
OTLP/HTTP telemetry to `OTEL_EXPORTER_OTLP_ENDPOINT` (default port 4318).
Quarkus uses OTLP/gRPC on port 4317. From the repository root, run
`docker compose up -d postgres otel-collector` to start the local Collector.
Its health check is available at `http://localhost:13133/`.

## Browser end-to-end tests

Install Playwright's Chromium browser once:

```sh
pnpm exec playwright install chromium
```

Run the isolated suite from `frontend/`:

```sh
pnpm test:e2e
```

The script creates a uniquely named Docker Compose project with disposable
PostgreSQL, Keycloak, Mailpit, and OpenTelemetry Collector services, starts the
real Next.js and Quarkus applications, and removes only its own project,
including its named database volume, on exit. Test users, credentials, database
files, and mailbox contents are disposable fixtures; they are never shared with or loaded by production. The
suite does not require a real Auth0 tenant or external accounts.
It also exercises collector failure during create/edit, database failure with
a sanitized form error and manual retry after recovery, keyboard-only form
submission, and responsive reflow widths. These scenarios control only the
uniquely named disposable test Compose project.

The edit screen preserves entered values after a `412` stale-version response
and offers explicit conflict recovery; `409` is displayed as an independent
business conflict, while missing `If-Match` (`428`) requests a page refresh.

## Checks

Run these commands from `frontend/`:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm build
pnpm test:e2e
```
