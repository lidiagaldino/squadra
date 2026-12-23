#!/bin/sh
set -eu

repository_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
compose_project="squadra-e2e-$$"
e2e_run_id="$$"
export SQUADRA_E2E_UID="$(id -u)"
export SQUADRA_E2E_GID="$(id -g)"
compose_file="$repository_root/compose.e2e.yaml"
export SQUADRA_E2E_COMPOSE_PROJECT="$compose_project"
export SQUADRA_E2E_COMPOSE_FILE="$compose_file"
export SQUADRA_E2E_RUN_ID="$e2e_run_id"

export SQUADRA_E2E_DB_PORT="${SQUADRA_E2E_DB_PORT:-55435}"
export SQUADRA_E2E_WEB_PORT="${SQUADRA_E2E_WEB_PORT:-3011}"
export PLAYWRIGHT_BASE_URL="${PLAYWRIGHT_BASE_URL:-http://127.0.0.1:$SQUADRA_E2E_WEB_PORT}"
export SQUADRA_E2E_OIDC_PORT="${SQUADRA_E2E_OIDC_PORT:-8180}"
export SQUADRA_E2E_MAILPIT_PORT="${SQUADRA_E2E_MAILPIT_PORT:-8025}"
export SQUADRA_E2E_OTEL_HTTP_PORT="${SQUADRA_E2E_OTEL_HTTP_PORT:-4322}"
export SQUADRA_E2E_OTEL_HEALTH_PORT="${SQUADRA_E2E_OTEL_HEALTH_PORT:-13135}"
otel_cert_dir=$(mktemp -d "${TMPDIR:-/tmp}/squadra-e2e-otel.XXXXXX")
export SQUADRA_E2E_OTEL_CERT_DIR="$otel_cert_dir"
export SQUADRA_E2E_OTEL_CA_CERT="$otel_cert_dir/ca.crt"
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
  rm -f "$otel_cert_dir/ca.key" "$otel_cert_dir/ca.crt" "$otel_cert_dir/server.key" "$otel_cert_dir/server.crt" "$otel_cert_dir/server.csr" "$otel_cert_dir/server.ext" "$otel_cert_dir/ca.srl"
  rmdir "$otel_cert_dir" 2>/dev/null || true
}
trap cleanup EXIT HUP INT TERM

otel_username="e2e-$(openssl rand -hex 8)"
otel_password=$(openssl rand -hex 24)
export SQUADRA_E2E_OTEL_HTPASSWD_ENTRY="$otel_username:$otel_password"
export SQUADRA_E2E_OTEL_AUTH_HEADER="Authorization=Basic $(printf '%s' "$SQUADRA_E2E_OTEL_HTPASSWD_ENTRY" | base64 | tr -d '\n')"
unset otel_password
openssl req -x509 -newkey rsa:2048 -nodes -sha256 -keyout "$otel_cert_dir/ca.key" -out "$otel_cert_dir/ca.crt" -days 1 -subj "/CN=Squadra E2E OTEL CA" -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" >/dev/null 2>&1
openssl req -new -newkey rsa:2048 -nodes -sha256 -keyout "$otel_cert_dir/server.key" -out "$otel_cert_dir/server.csr" -subj "/CN=localhost" >/dev/null 2>&1
printf '%s\n' "subjectAltName=DNS:localhost,IP:127.0.0.1" "extendedKeyUsage=serverAuth" "keyUsage=digitalSignature,keyEncipherment" > "$otel_cert_dir/server.ext"
openssl x509 -req -in "$otel_cert_dir/server.csr" -CA "$otel_cert_dir/ca.crt" -CAkey "$otel_cert_dir/ca.key" -CAcreateserial -out "$otel_cert_dir/server.crt" -days 1 -sha256 -extfile "$otel_cert_dir/server.ext" >/dev/null 2>&1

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
