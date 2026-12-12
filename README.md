# Squadra

A modular monolith for managing sports tournaments. It includes a reactive
Quarkus API and a Next.js web application. The current codebase provides the
I00 technical foundation and contains no business features.

## Technology stack

- Backend: Java 21, Quarkus Reactive, Hibernate Reactive, Mutiny, PostgreSQL,
  and Flyway. See [backend/README.md](backend/README.md).
- Frontend: Node.js 26.15.0 LTS, pnpm 12.27.0, Next.js App Router, strict
  TypeScript, Tailwind CSS, and shadcn/ui. See
  [frontend/README.md](frontend/README.md).
- Observability: OpenTelemetry with OTLP export configured through environment
  variables.
- The browser never calls the Quarkus API directly. Next.js makes all backend
  requests server-side.

## Local validation

Run these commands from the repository root:

```sh
test -f .env || cp .env.example .env
docker compose up -d postgres otel-collector
./backend/mvnw -f backend/pom.xml verify
cd frontend
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Compose starts PostgreSQL on `localhost:55433` and the Collector on
`localhost:4317` (OTLP/gRPC), `localhost:4318` (OTLP/HTTP), and
`localhost:13133` (health check). PostgreSQL stores data in the
`squadra-local_postgres-data-v18` volume. `docker compose down` preserves this
volume. Use `docker compose down -v` only when you want to delete the local
database. Backend integration tests use a real PostgreSQL instance. CI is
defined in `.github/workflows/ci.yml`. External deployment remains blocked
until hosting is selected and approved.

## Local homologation preparation

Copy `.env.homologation.example` to `.env.homologation` and set a local value
for `DB_PASSWORD`. Git ignores this local file.

```sh
docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml config
docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml up --build -d
curl -fsS http://127.0.0.1:3001/
docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml ps
docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml down
```

This setup runs local containers only. The web application binds to loopback;
the API is available only on the Compose network; PostgreSQL and the Collector
use configurable loopback ports. It does not publish images or deploy to an
external environment.
