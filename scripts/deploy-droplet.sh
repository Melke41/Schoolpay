#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Immutable SHA Deploy, Health-Check Loop, Auto-Rollback & Image Retention
# Executed on the DigitalOcean droplet by CD or run manually for rollback.
# ==============================================================================

set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/schoolpay}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env.production}"
TARGET_SHA="${TARGET_SHA:?TARGET_SHA must be set}"
DOCKER_USERNAME="${DOCKER_USERNAME:?DOCKER_USERNAME must be set}"
KEEP_IMAGES="${KEEP_IMAGES:-5}"
HEALTH_CHECK_RETRIES="${HEALTH_CHECK_RETRIES:-24}"
HEALTH_CHECK_INTERVAL="${HEALTH_CHECK_INTERVAL:-5}"
SKIP_PULL="${SKIP_PULL:-false}"

cd "$DEPLOY_DIR"

compose_cmd() {
    if command -v docker-compose >/dev/null 2>&1; then
        docker-compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"
    else
        docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"
    fi
}

prune_old_images() {
    local repo="$1"
    local keep_count="$2"
    local current_img="$3"
    local prev_img="${4:-}"

    # List image tags newest-first (docker images outputs created order, newest first)
    mapfile -t tags < <(docker images --format '{{.Repository}}:{{.Tag}}' "$repo" 2>/dev/null | grep -v ':<none>$' || true)
    local kept=0
    for img in "${tags[@]}"; do
        if [[ "$img" == "$current_img" ]] || [[ -n "$prev_img" && "$img" == "$prev_img" ]]; then
            continue
        fi
        kept=$((kept + 1))
        if [[ $kept -gt $keep_count ]]; then
            echo "Pruning old image: $img"
            docker rmi "$img" >/dev/null 2>&1 || true
        fi
    done
}

NEW_BACKEND_IMAGE="${DOCKER_USERNAME}/schoolpay-backend:${TARGET_SHA}"
NEW_FRONTEND_IMAGE="${DOCKER_USERNAME}/schoolpay-frontend:${TARGET_SHA}"

# Record currently running images before mutating containers for rollback
PREV_BACKEND_IMAGE=$(docker inspect --format='{{.Config.Image}}' schoolpay-backend 2>/dev/null || true)
PREV_FRONTEND_IMAGE=$(docker inspect --format='{{.Config.Image}}' schoolpay-frontend 2>/dev/null || true)

if [[ -n "$PREV_BACKEND_IMAGE" && "$PREV_BACKEND_IMAGE" != "$NEW_BACKEND_IMAGE" ]]; then
    echo "$PREV_BACKEND_IMAGE" > .previous_backend_image
    echo "${PREV_FRONTEND_IMAGE:-}" > .previous_frontend_image
fi

if [[ "$SKIP_PULL" != "true" ]]; then
    docker pull "$NEW_BACKEND_IMAGE"
    docker pull "$NEW_FRONTEND_IMAGE"
fi

export BACKEND_IMAGE="$NEW_BACKEND_IMAGE"
export FRONTEND_IMAGE="$NEW_FRONTEND_IMAGE"
export SENTRY_RELEASE="$TARGET_SHA"

# Recreate backend container (brief startup downtime on single droplet)
compose_cmd up -d --no-deps backend

echo "Waiting for backend health probe (${HEALTH_CHECK_RETRIES} attempts x ${HEALTH_CHECK_INTERVAL}s)..."
HEALTHY=false
for i in $(seq 1 "$HEALTH_CHECK_RETRIES"); do
    sleep "$HEALTH_CHECK_INTERVAL"
    if docker inspect --format='{{json .State.Health.Status}}' schoolpay-backend 2>/dev/null | grep -q '"healthy"'; then
        echo "Backend container is healthy (attempt ${i}/${HEALTH_CHECK_RETRIES})!"
        HEALTHY=true
        break
    fi
    echo "Health check attempt ${i}/${HEALTH_CHECK_RETRIES}: waiting for container readiness..."
done

if [[ "$HEALTHY" != "true" ]]; then
    echo "CRITICAL: Backend container failed health check! Logs tail:" >&2
    compose_cmd logs --tail 100 backend || docker logs schoolpay-backend --tail 100 || true
    if [[ -n "$PREV_BACKEND_IMAGE" && "$PREV_BACKEND_IMAGE" != "$NEW_BACKEND_IMAGE" ]]; then
        echo "Rolling back backend container to ${PREV_BACKEND_IMAGE}..." >&2
        echo "WARNING: If Flyway applied a forward migration, container rollback does not revert schema changes." >&2
        BACKEND_IMAGE="$PREV_BACKEND_IMAGE" compose_cmd up -d --no-deps backend || true
    fi
    echo "Halting deployment before updating frontend." >&2
    exit 1
fi

# Recreate frontend container
compose_cmd up -d --no-deps frontend

echo "$TARGET_SHA" > .current_sha

# Keep last N SHA-tagged images + current/previous; prune dangling (<none>) images
prune_old_images "${DOCKER_USERNAME}/schoolpay-backend" "$KEEP_IMAGES" "$NEW_BACKEND_IMAGE" "$PREV_BACKEND_IMAGE"
prune_old_images "${DOCKER_USERNAME}/schoolpay-frontend" "$KEEP_IMAGES" "$NEW_FRONTEND_IMAGE" "$PREV_FRONTEND_IMAGE"
docker image prune -f >/dev/null 2>&1 || true

echo "Deployment of ${TARGET_SHA} complete!"
