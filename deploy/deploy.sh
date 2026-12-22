#!/usr/bin/env bash
# Deploy one version from the registry, check it, and go back to the last
# healthy version if anything fails.
#
#   deploy/deploy.sh VERSION        VERSION is a commit SHA that has images
#
# Needs in the environment: POSTGRES_PASSWORD. Optional: DB_HOST, HTTP_PORT,
# BACKEND_REPLICAS, IMAGE_PREFIX, READY_TIMEOUT (seconds), STATE_DIR.
# Exit code: 0 only if VERSION itself is running and healthy. After a rollback
# it is 1, even a successful one, so the failure stays visible.
set -euo pipefail
cd "$(dirname "$0")/.."

version=${1:?usage: deploy/deploy.sh VERSION}
: "${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}"
state=${STATE_DIR:-deploy/state}
healthy=$state/healthy      # compose file and settings of the last good version
candidate=$state/candidate  # the same for the version being deployed
marker=$state/marker.json   # a record written before the update
port=${HTTP_PORT:-8080}
replicas=${BACKEND_REPLICAS:-3}
export READY_TIMEOUT=${READY_TIMEOUT:-120}
started=$(date +%s)

log() { echo "[$(date -u +%H:%M:%S)] $*"; }
summary() { echo "$*"; if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "$*" >> "$GITHUB_STEP_SUMMARY"; fi; }

# Settings of a version, except the password: that stays in the environment.
mkdir -p "$candidate"
cp docker-compose.prod.yml "$candidate/docker-compose.yml"
cat > "$candidate/settings.env" <<EOF
APP_VERSION=$version
IMAGE_PREFIX=${IMAGE_PREFIX:-ghcr.io/erfnzdeh/selab-ci-cd}
POSTGRES_DB=${POSTGRES_DB:-selab}
POSTGRES_USER=${POSTGRES_USER:-selab}
DB_HOST=${DB_HOST:-db}
HTTP_PORT=$port
BACKEND_REPLICAS=$replicas
EOF
# Compose prefers the shell's variables to --env-file. Without this, a wrong
# DB_HOST of the new version would follow us into the rollback.
unset APP_VERSION IMAGE_PREFIX POSTGRES_DB POSTGRES_USER DB_HOST HTTP_PORT BACKEND_REPLICAS

compose() { # compose DIR ARGS...
  local dir=$1; shift
  docker compose --project-directory "$dir" --env-file "$dir/settings.env" -f "$dir/docker-compose.yml" "$@"
}
version_in() { sed -n 's/^APP_VERSION=//p' "$1/settings.env"; }

# Start the version in DIR and check it: three healthy instances before the
# deadline, the expected version through Nginx, and the old data.
start_and_check() {
  if [ -z "$previous" ]; then
    # Several instances starting together on an empty database race to create
    # the tables and the demo data, and one of them crashes. One goes first.
    compose "$1" up -d --quiet-pull --scale backend=1 backend || return 1
    compose "$1" ps -q backend | python3 deploy/smoke.py ready --replicas 1 --timeout "$READY_TIMEOUT" || return 1
  fi
  compose "$1" up -d --quiet-pull backend || return 1
  compose "$1" ps -q backend | python3 deploy/smoke.py ready --replicas "$replicas" --timeout "$READY_TIMEOUT" || return 1
  compose "$1" up -d --no-deps nginx || return 1
  python3 deploy/smoke.py check "http://localhost:$port" --version "$(version_in "$1")" \
    --replicas "$replicas" --marker "$marker" || return 1
}

# Only the two versioned images: an app deployment never changes the database's.
log "Pulling the images of $version"
if ! compose "$candidate" pull --quiet backend nginx; then
  summary "**Deployment of \`$version\` failed**: its images could not be pulled. Nothing was changed."
  exit 1
fi

if [ -d "$healthy" ]; then
  previous=$(version_in "$healthy")
  log "Last healthy version: $previous (images and settings kept in $healthy)"
  # On purpose: stop all old instances first, so the downtime can be measured.
  log "Stopping the old backend instances"
  compose "$healthy" stop backend
else
  previous=
  log "Empty environment: first deployment"
fi

log "Starting $version"
if start_and_check "$candidate"; then
  rm -rf "$healthy" && cp -R "$candidate" "$healthy"
  summary "**Deployed \`$version\`** in $(($(date +%s) - started)) s: $replicas healthy instances, right version, data intact. Recorded as the last healthy version."
  exit 0
fi

log "FAILED: $version did not pass the checks. Cause, from the backend log:"
compose "$candidate" logs --no-log-prefix --tail 400 backend 2>&1 | grep -E 'Caused by|APPLICATION FAILED|FATAL' | sort | uniq -c | sort -rn | head -8 || true
summary "**Deployment of \`$version\` failed** the health or smoke check."

if [ -z "$previous" ]; then
  summary "**Rollback: not possible**, there is no previous healthy version."
  exit 1
fi

log "ROLLBACK: going back to $previous with its own settings, without a build"
compose "$candidate" stop backend || true
if start_and_check "$healthy"; then
  summary "**Rollback: succeeded.** \`$previous\` answers again and the data is intact. The deployment is still marked as failed."
else
  summary "**Rollback: FAILED.** \`$previous\` did not pass the checks either; the service needs a person."
fi
exit 1
