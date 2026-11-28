#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Alert Notification Helper (Telegram + Email + Webhook)
# Usage: alert-notify.sh "<SUBJECT>" "<MESSAGE>"
# Reads TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ALERT_EMAIL, HEALTHCHECK_ALERT_URL
# from environment (or /opt/schoolpay/.env.production).
# ==============================================================================

set -euo pipefail

SUBJECT="${1:-SchoolPay Alert}"
MESSAGE="${2:-No details provided}"
ENV_FILE="${ENV_FILE:-/opt/schoolpay/.env.production}"

if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck source=/dev/null
    source "$ENV_FILE"
    set +a
fi

FULL_TEXT="[SchoolPay] ${SUBJECT}
${MESSAGE}
Host: $(hostname)
Time: $(date -u +'%Y-%m-%dT%H:%M:%SZ')"

# 1. Telegram Bot API (free tier)
if [[ -n "${TELEGRAM_BOT_TOKEN:-}" && -n "${TELEGRAM_CHAT_ID:-}" ]]; then
    curl -fsS --max-time 10 \
        -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
        --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
        --data-urlencode "text=${FULL_TEXT}" >/dev/null 2>&1 || true
fi

# 2. Email via local MTA (mail / sendmail) if configured
if [[ -n "${ALERT_EMAIL:-}" ]]; then
    if command -v mail >/dev/null 2>&1; then
        printf '%s\n' "$FULL_TEXT" | mail -s "[SchoolPay] ${SUBJECT}" "$ALERT_EMAIL" >/dev/null 2>&1 || true
    elif command -v sendmail >/dev/null 2>&1; then
        printf 'Subject: [SchoolPay] %s\n\n%s\n' "$SUBJECT" "$FULL_TEXT" | sendmail "$ALERT_EMAIL" >/dev/null 2>&1 || true
    fi
fi
