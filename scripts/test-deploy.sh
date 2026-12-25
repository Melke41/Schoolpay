#!/usr/bin/env bash
# Isolated simulated container state. No daemon or registry access.
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
export PATH="$scratch:$PATH" DEPLOY_DIR="$scratch" SPRING_PROFILES_ACTIVE=staging
export DOCKER_USERNAME=fixture TARGET_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export PREVIOUS=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
export HEALTH_CHECK_INTERVAL=0 HEALTH_CHECK_RETRIES=2 SKIP_PULL=true
cat > "$scratch/docker" <<'MOCK'
#!/usr/bin/env bash
set -eu
case "$1" in
inspect)
    service=${3#schoolpay-}
    if [[ "$2" == *State.Health* ]]; then
        status=healthy
        if [[ "$service" == "${FAIL_SERVICE:-}" && "$SENTRY_RELEASE" == "$TARGET_SHA" ]]; then status=unhealthy; fi
        echo "fixture/schoolpay-$service:$SENTRY_RELEASE $status"
    else
        echo "fixture/schoolpay-$service:$PREVIOUS"
    fi ;;
compose) echo "$SENTRY_RELEASE ${!#}" >>calls ;;
images|image) ;;
*) exit 2 ;;
esac
MOCK
printf '%s\n' '#!/bin/bash' 'exec docker compose "$@"' > "$scratch/docker-compose"
chmod +x "$scratch/docker" "$scratch/docker-compose"
for service in frontend backend; do
    : > "$scratch/calls"
    if FAIL_SERVICE="$service" bash scripts/deploy-droplet.sh; then exit 1; fi
    [[ ! -e "$scratch/.current_sha" ]]
    [[ "$(tail -2 "$scratch/calls")" == "$(printf '%s backend\n%s frontend' "$PREVIOUS" "$PREVIOUS")" ]]
done
bash scripts/deploy-droplet.sh
[[ "$(cat "$scratch/.current_sha")" == "$TARGET_SHA" ]]
echo 'Container readiness and paired rollback simulations passed'
