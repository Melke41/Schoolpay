#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Uptime, Error-Rate, Webhook & Stuck-Payment Monitor
# Cron (every 5 minutes): */5 * * * * /opt/schoolpay/scripts/monitor.sh
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-/opt/schoolpay/.env.production}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8080/api/health}"
LOG_FILE="${LOG_FILE:-/opt/schoolpay/logs/monitor.log}"
ERROR_LOG_THRESHOLD="${ERROR_LOG_THRESHOLD:-10}"
WEBHOOK_FAIL_THRESHOLD="${WEBHOOK_FAIL_THRESHOLD:-3}"
PENDING_THRESHOLD_MINUTES="${PENDING_THRESHOLD_MINUTES:-30}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-schoolpay-backend}"

mkdir -p "$(dirname "$LOG_FILE")"

if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck source=/dev/null
    source "$ENV_FILE"
    set +a
fi

timestamp() {
    date -u "+%Y-%m-%dT%H:%M:%SZ"
}

notify() {
    local subject="$1"
    local body="$2"
    if [[ -x "${SCRIPT_DIR}/alert-notify.sh" ]]; then
        ENV_FILE="$ENV_FILE" "${SCRIPT_DIR}/alert-notify.sh" "$subject" "$body" || true
    fi
}

check_health() {
    local tmp_body
    tmp_body=$(mktemp)
    local code
    code=$(curl -sS -o "$tmp_body" -w "%{http_code}" --max-time 10 "$HEALTH_URL" || echo "000")
    local ok="false"
    if [[ "$code" == "200" ]] && grep -q '"UP"' "$tmp_body"; then
        ok="true"
    fi
    rm -f "$tmp_body"
    echo "${code}:${ok}"
}

ALERTS=0

# 1. Uptime check + bounded auto-recovery
RESULT=$(check_health)
HTTP_CODE="${RESULT%%:*}"
IS_UP="${RESULT##*:}"

if [[ "$IS_UP" != "true" ]]; then
    echo "$(timestamp) ALERT: Health check failed (HTTP ${HTTP_CODE})" >> "$LOG_FILE"
    notify "API Health Check Failed (HTTP ${HTTP_CODE})" "Endpoint ${HEALTH_URL} returned HTTP ${HTTP_CODE}. Attempting container restart."

    if command -v docker-compose >/dev/null 2>&1; then
        docker-compose -f /opt/schoolpay/docker-compose.prod.yml --env-file "$ENV_FILE" restart backend || true
    elif command -v docker >/dev/null 2>&1; then
        docker compose -f /opt/schoolpay/docker-compose.prod.yml --env-file "$ENV_FILE" restart backend || true
    fi

    RECOVERED=false
    for i in $(seq 1 12); do
        sleep 5
        R2=$(check_health)
        if [[ "${R2##*:}" == "true" ]]; then
            RECOVERED=true
            echo "$(timestamp) Backend recovered after restart (attempt ${i}/12)" >> "$LOG_FILE"
            notify "API Recovered" "Backend recovered after restart on attempt ${i}/12."
            break
        fi
    done

    if [[ "$RECOVERED" != "true" ]]; then
        echo "$(timestamp) CRITICAL: Backend failed to recover after restart" >> "$LOG_FILE"
        notify "CRITICAL: API Down After Restart" "Backend failed health check for 60s after restart."
        ALERTS=$((ALERTS + 1))
    fi
else
    echo "$(timestamp) OK: Health check passed (HTTP 200 UP)" >> "$LOG_FILE"
fi

# 2. Error rate & 3. Webhook failure checks (from last 5m of container logs)
if command -v docker >/dev/null 2>&1 && docker inspect "$BACKEND_CONTAINER" >/dev/null 2>&1; then
    RECENT_LOGS=$(docker logs --since 5m "$BACKEND_CONTAINER" 2>&1 || true)

    ERROR_COUNT=$(printf '%s\n' "$RECENT_LOGS" | grep -cE ' ERROR | 5[0-9]{2} ' || true)
    if [[ "$ERROR_COUNT" -ge "$ERROR_LOG_THRESHOLD" ]]; then
        echo "$(timestamp) ALERT: High error rate (${ERROR_COUNT} errors in 5m)" >> "$LOG_FILE"
        notify "High Backend Error Rate" "Detected ${ERROR_COUNT} ERROR/5xx log entries in the last 5 minutes (threshold: ${ERROR_LOG_THRESHOLD})."
        ALERTS=$((ALERTS + 1))
    fi

    WEBHOOK_FAILS=$(printf '%s\n' "$RECENT_LOGS" | grep -ciE 'webhook.*fail|invalid.*chapa.*signature|webhook signature.*invalid' || true)
    if [[ "$WEBHOOK_FAILS" -ge "$WEBHOOK_FAIL_THRESHOLD" ]]; then
        echo "$(timestamp) ALERT: Webhook failures (${WEBHOOK_FAILS} in 5m)" >> "$LOG_FILE"
        notify "Payment Webhook Failures" "Detected ${WEBHOOK_FAILS} webhook/signature failures in the last 5 minutes (threshold: ${WEBHOOK_FAIL_THRESHOLD})."
        ALERTS=$((ALERTS + 1))
    fi
fi

# 4. Payments stuck in PENDING beyond threshold
DB_CONN="${MONITOR_DB_URL:-${DB_BACKUP_URL:-}}"
if [[ -n "$DB_CONN" ]] && command -v psql >/dev/null 2>&1; then
    STUCK_COUNT=$(psql "$DB_CONN" -tAc "SELECT count(*) FROM payments WHERE status = 'PENDING' AND created_at < NOW() - INTERVAL '${PENDING_THRESHOLD_MINUTES} minutes';" 2>/dev/null | tr -d '[:space:]' || echo "")
    if [[ "$STUCK_COUNT" =~ ^[0-9]+$ ]] && [[ "$STUCK_COUNT" -gt 0 ]]; then
        echo "$(timestamp) ALERT: ${STUCK_COUNT} payment(s) stuck in PENDING > ${PENDING_THRESHOLD_MINUTES}m" >> "$LOG_FILE"
        notify "Payments Stuck in PENDING" "${STUCK_COUNT} payment(s) have remained PENDING for more than ${PENDING_THRESHOLD_MINUTES} minutes."
        ALERTS=$((ALERTS + 1))
    fi
fi

if [[ "$ALERTS" -gt 0 ]]; then
    exit 1
fi
exit 0
