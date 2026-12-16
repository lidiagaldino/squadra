# Squadra backend

## Local requirements

- Java 21 LTS.
- Docker with Testcontainers support for integration tests.
- The Maven Wrapper downloads the Maven distribution pinned by the project.

## Run the tests

Run this command from the repository root:

```sh
./backend/mvnw -f backend/pom.xml verify
```

Tests start a real PostgreSQL instance through Quarkus Dev Services, apply the
Flyway migrations, and verify the connection through the reactive client.

## Run in development mode

Start PostgreSQL and the Collector from the repository root:

```sh
test -f .env || cp .env.example .env
docker compose up -d postgres otel-collector
```

In another terminal, load the same local credentials and start Quarkus:

```sh
set -a
. ./.env
set +a
./backend/mvnw -f backend/pom.xml quarkus:dev
```

Set `OIDC_ISSUER` to the exact Auth0 issuer URL (including its trailing slash)
and `OIDC_AUDIENCE` to the Auth0 API identifier before starting Quarkus. The
API accepts only RS256 access tokens with the configured issuer and audience.
Automated tests use a disposable WireMock OIDC provider and do not need these
Auth0 values or a real tenant.

## Technical endpoints

- `GET /api/v1/bootstrap`
- `GET /api/v1/auth/check` (requires a valid bearer access token)
- `GET /q/health/live`
- `GET /q/health/ready`

Championship editing uses `PATCH /api/v1/championships/{id}` with
`Content-Type: application/merge-patch+json` and the strong quoted `ETag` from
the latest details response in `If-Match`. The API returns `400` for malformed
preconditions or patch data, `428` when `If-Match` is missing, `404` when the
championship is outside the caller's membership scope, `403` for an existing
membership without edit permission, `412` for a stale version, and `409` only
for an independent business conflict. Authorization is checked before the
version comparison. Errors use `application/problem+json`.

The backend sends OTLP/gRPC telemetry to `OTEL_EXPORTER_OTLP_ENDPOINT`, which
defaults to `http://localhost:4317` for local development. Export is
asynchronous; an unavailable Collector does not interrupt HTTP responses.
Quarkus automatic observability Dev Services are disabled in the `dev` profile
so the application uses the Collector from Compose.

The Collector health check is available at `http://localhost:13133/`. Run
`docker compose down` to stop local services without deleting the database.
