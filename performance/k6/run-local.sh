#!/bin/sh
set -eu

scenario=${1:-reads}
if [ "${SQUADRA_PERF_DISPOSABLE:-}" != "true" ]; then
  printf 'Refusing to run: set SQUADRA_PERF_DISPOSABLE=true for an isolated E2E database.\n' >&2
  exit 2
fi

if [ -z "${COOKIE_FILE:-}" ] || [ ! -f "$COOKIE_FILE" ]; then
  printf 'Set COOKIE_FILE to a short-lived, permission-restricted session cookie file.\n' >&2
  exit 2
fi

case "$scenario" in
  reads)
    script=authenticated-reads.js
    : "${CHAMPIONSHIP_ID:?Set CHAMPIONSHIP_ID}"
    : "${CATEGORY_ID:?Set CATEGORY_ID}"
    : "${TEAM_ID:?Set TEAM_ID}"
    ;;
  write)
    script=synthetic-athlete-write.js
    : "${CHAMPIONSHIP_ID:?Set CHAMPIONSHIP_ID}"
    ;;
  roster-profile)
    script=roster-count-profile.js
    : "${CHAMPIONSHIP_ID:?Set CHAMPIONSHIP_ID}"
    : "${CATEGORY_ID:?Set CATEGORY_ID}"
    : "${ROSTER_TEAM_IDS:?Set ROSTER_TEAM_IDS}"
    ;;
  *)
    printf 'Unknown scenario: %s (use reads or write).\n' "$scenario" >&2
    exit 2
    ;;
esac

base_url=${BASE_URL:-http://host.docker.internal:3011}
docker run --rm \
  --user "$(id -u):$(id -g)" \
  --add-host=host.docker.internal:host-gateway \
  --mount "type=bind,src=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd),dst=/scripts,readonly" \
  --mount "type=bind,src=$COOKIE_FILE,dst=/run/secrets/squadra-session-cookie,readonly" \
  -e BASE_URL="$base_url" \
  -e "PUBLIC_HOST=${PUBLIC_HOST:-127.0.0.1:3011}" \
  -e COOKIE_FILE=/run/secrets/squadra-session-cookie \
  -e CHAMPIONSHIP_ID="$CHAMPIONSHIP_ID" \
  -e "CATEGORY_ID=${CATEGORY_ID:-}" \
  -e "TEAM_ID=${TEAM_ID:-}" \
  -e "ATHLETE_QUERY=${ATHLETE_QUERY:-Atleta Performance}" \
  -e "ROSTER_TEAM_IDS=${ROSTER_TEAM_IDS:-}" \
  -e "VUS=${VUS:-5}" \
  -e "DURATION=${DURATION:-30s}" \
  -e HOME=/tmp \
  -e TMPDIR=/tmp \
  -e XDG_CONFIG_HOME=/tmp \
  -e XDG_CACHE_HOME=/tmp \
  grafana/k6:1.8.3-with-browser run "/scripts/$script"
