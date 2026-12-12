# Squadra web application

This Next.js App Router application is part of the technical foundation. The
home page requests `GET /api/v1/bootstrap` from the Next.js server; the browser
never calls the Quarkus API directly.

## Requirements

- Node.js 26.15.0 LTS, as specified in the root `.nvmrc` file.
- pnpm 12.27.0, pinned in `package.json`.
- The backend must be available at `http://localhost:8081` to show a successful
  status.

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

Open `http://localhost:3000`. If the backend is unavailable, the page displays
a safe message in Portuguese.

The Next.js server reads `SQUADRA_API_URL`. The web application exports
OTLP/HTTP telemetry to `OTEL_EXPORTER_OTLP_ENDPOINT` (default port 4318).
Quarkus uses OTLP/gRPC on port 4317. From the repository root, run
`docker compose up -d postgres otel-collector` to start the local Collector.
Its health check is available at `http://localhost:13133/`.

## Checks

Run these commands from `frontend/`:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```
