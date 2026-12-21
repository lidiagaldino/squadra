#!/bin/sh
set -eu

repository_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
compose_project="squadra-e2e-$$"
e2e_run_id="$$"
compose_file="$repository_root/compose.e2e.yaml"
export SQUADRA_E2E_COMPOSE_PROJECT="$compose_project"
export SQUADRA_E2E_COMPOSE_FILE="$compose_file"
export SQUADRA_E2E_RUN_ID="$e2e_run_id"

export SQUADRA_E2E_DB_PORT="${SQUADRA_E2E_DB_PORT:-55435}"
export SQUADRA_E2E_WEB_PORT="${SQUADRA_E2E_WEB_PORT:-3011}"
export PLAYWRIGHT_BASE_URL="${PLAYWRIGHT_BASE_URL:-http://127.0.0.1:$SQUADRA_E2E_WEB_PORT}"
export SQUADRA_E2E_OIDC_PORT="${SQUADRA_E2E_OIDC_PORT:-8180}"
export SQUADRA_E2E_MAILPIT_PORT="${SQUADRA_E2E_MAILPIT_PORT:-8025}"
export SQUADRA_E2E_OTEL_GRPC_PORT="${SQUADRA_E2E_OTEL_GRPC_PORT:-4321}"
export SQUADRA_E2E_OTEL_HTTP_PORT="${SQUADRA_E2E_OTEL_HTTP_PORT:-4322}"
export SQUADRA_E2E_OTEL_HEALTH_PORT="${SQUADRA_E2E_OTEL_HEALTH_PORT:-13135}"
export SQUADRA_E2E_OIDC_ISSUER="http://localhost:$SQUADRA_E2E_OIDC_PORT/realms/squadra-e2e"
oidc_discovery_url="http://127.0.0.1:$SQUADRA_E2E_OIDC_PORT/realms/squadra-e2e/.well-known/openid-configuration"
export SQUADRA_E2E="true"
export SQUADRA_E2E_SESSION_DURATION_SECONDS="${SQUADRA_E2E_SESSION_DURATION_SECONDS:-60}"
frontend_tsconfig="$repository_root/frontend/tsconfig.json"
tsconfig_backup=$(mktemp "${TMPDIR:-/tmp}/squadra-e2e-tsconfig.XXXXXX")
cp "$frontend_tsconfig" "$tsconfig_backup"

if [ -n "${MAVEN_USER_HOME:-}" ]; then
  export SQUADRA_MAVEN_REPO_LOCAL="${SQUADRA_MAVEN_REPO_LOCAL:-$MAVEN_USER_HOME/repository}"
fi

cleanup() {
  if [ -f "$tsconfig_backup" ]; then
    if cp "$tsconfig_backup" "$frontend_tsconfig"; then
      rm -f "$tsconfig_backup"
    else
      printf 'Could not restore the original frontend tsconfig.json\n' >&2
    fi
  fi
  if [ -n "${SQUADRA_E2E_TRACE_LOG:-}" ]; then
    docker compose --project-name "$compose_project" -f "$compose_file" logs --no-color otel-collector > "$SQUADRA_E2E_TRACE_LOG" 2>&1 || true
    printf 'Collector output captured at %s\n' "$SQUADRA_E2E_TRACE_LOG"
  fi
  if [ -n "${SQUADRA_E2E_IDP_LOG:-}" ]; then
    docker compose --project-name "$compose_project" -f "$compose_file" logs --no-color keycloak > "$SQUADRA_E2E_IDP_LOG" 2>&1 || true
    printf 'Disposable OIDC provider output captured at %s\n' "$SQUADRA_E2E_IDP_LOG"
  fi
  docker compose --project-name "$compose_project" -f "$compose_file" down --remove-orphans --volumes
}
trap cleanup EXIT HUP INT TERM

docker compose --project-name "$compose_project" -f "$compose_file" up -d --wait postgres mailpit otel-collector
docker compose --project-name "$compose_project" -f "$compose_file" up -d keycloak

attempt=0
until curl --max-time 3 --fail --silent "$oidc_discovery_url" >/dev/null; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 90 ]; then
    docker compose --project-name "$compose_project" -f "$compose_file" logs keycloak
    exit 1
  fi
  sleep 2
done

cd "$repository_root/frontend"
pnpm exec playwright test "$@"
