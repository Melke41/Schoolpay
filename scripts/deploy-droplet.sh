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

[[ "$TARGET_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Expected full Git SHA" >&2; exit 1; }
case "${SPRING_PROFILES_ACTIVE:?Specify staging or prod}" in
    staging|prod) ;;
    *) echo "Unsupported deployment profile" >&2; exit 1 ;;
esac
export SPRING_PROFILES_ACTIVE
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

if [[ "${RESTORING:-false}" != true && -n "$PREV_BACKEND_IMAGE" && "$PREV_BACKEND_IMAGE" != "$NEW_BACKEND_IMAGE" ]]; then
    echo "$PREV_BACKEND_IMAGE" > .previous_backend_image
    echo "${PREV_FRONTEND_IMAGE:-}" > .previous_frontend_image
elif [[ "${RESTORING:-false}" != true ]]; then
    : > .previous_backend_image
    : > .previous_frontend_image
fi

if [[ "$SKIP_PULL" != "true" ]]; then
    docker pull "$NEW_BACKEND_IMAGE"
    docker pull "$NEW_FRONTEND_IMAGE"
fi

export BACKEND_IMAGE="$NEW_BACKEND_IMAGE"
export FRONTEND_IMAGE="$NEW_FRONTEND_IMAGE"
export SENTRY_RELEASE="$TARGET_SHA"

start_and_verify() {
    local service="$1" expected="$2" status
    compose_cmd up -d --no-deps "$service" || return 1
    for ((i=1; i<=HEALTH_CHECK_RETRIES; i++)); do
        sleep "$HEALTH_CHECK_INTERVAL" || return 1
        status=$(docker inspect --format='{{.Config.Image}} {{.State.Health.Status}}' "schoolpay-$service" 2>/dev/null) || continue
        if [[ "$status" == "$expected healthy" ]]; then
            echo "$service passed readiness on $expected"
            return 0
        fi
    done
    return 1
}

if ! start_and_verify backend "$BACKEND_IMAGE" || ! start_and_verify frontend "$FRONTEND_IMAGE"; then
    echo "Release failed. Database migrations are not reverted by container rollback." >&2
    [[ "${RESTORING:-false}" != true ]] || exit 1
    previous_sha="${PREV_BACKEND_IMAGE##*:}"
    if [[ "$previous_sha" =~ ^[0-9a-f]{40}$ &&
          "$PREV_BACKEND_IMAGE" == "$DOCKER_USERNAME/schoolpay-backend:$previous_sha" &&
          "$PREV_FRONTEND_IMAGE" == "$DOCKER_USERNAME/schoolpay-frontend:$previous_sha" &&
          "$previous_sha" != "$TARGET_SHA" ]]; then
        export BACKEND_IMAGE="$PREV_BACKEND_IMAGE" FRONTEND_IMAGE="$PREV_FRONTEND_IMAGE" SENTRY_RELEASE="$previous_sha"
        if start_and_verify backend "$BACKEND_IMAGE" && start_and_verify frontend "$FRONTEND_IMAGE"; then
            echo "Restored both containers at $previous_sha" >&2
        else
            echo "Rollback failed readiness. Operator intervention required." >&2
        fi
    else
        echo "No matching previous image pair. Operator intervention required." >&2
    fi
    exit 1
fi

echo "$TARGET_SHA" > .current_sha

# Keep last N SHA-tagged images + current/previous; prune dangling (<none>) images
prune_old_images "${DOCKER_USERNAME}/schoolpay-backend" "$KEEP_IMAGES" "$NEW_BACKEND_IMAGE" "$PREV_BACKEND_IMAGE"
prune_old_images "${DOCKER_USERNAME}/schoolpay-frontend" "$KEEP_IMAGES" "$NEW_FRONTEND_IMAGE" "$PREV_FRONTEND_IMAGE"
docker image prune -f >/dev/null 2>&1 || true

echo "Deployment of ${TARGET_SHA} complete!"
