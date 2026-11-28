#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Server Health, Disk & SSL Certificate Monitoring Script
# Target OS: Ubuntu 22.04 LTS (DigitalOcean Droplet)
#
# Checks:
# 1. Root disk filesystem usage (alert if >= DISK_THRESHOLD_PERCENT, default 80%)
# 2. SSL Certificate expiration for schoolpay.et (alert if <= CERT_MIN_DAYS, default 14 days)
# 3. Docker service active status
#
# Pings dead-man's-switch or alert webhook on failure.
# ==============================================================================

set -euo pipefail

ENV_FILE="${ENV_FILE:-/opt/schoolpay/.env.production}"
DISK_THRESHOLD_PERCENT="${DISK_THRESHOLD_PERCENT:-80}"
CERT_MIN_DAYS="${CERT_MIN_DAYS:-14}"
ALERT_PING_URL="${HEALTHCHECK_ALERT_URL:-}"
CERT_PATH="/etc/letsencrypt/live/schoolpay.et/fullchain.pem"
FAILURES=0

log() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] $*"
}

log_error() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] [ALERT] $*" >&2
}

# Load environment if present
if [[ -f "$ENV_FILE" ]]; then
    # shellcheck source=/dev/null
    set -a
    source "$ENV_FILE"
    set +a
fi

log "Running SchoolPay server health, disk, and certificate checks..."

# 1. Disk usage check
DISK_USAGE=$(df -h / | awk 'NR==2 {print $5}' | tr -d '%')
log "Root filesystem disk usage: ${DISK_USAGE}% (Threshold: ${DISK_THRESHOLD_PERCENT}%)"

if [[ "$DISK_USAGE" -ge "$DISK_THRESHOLD_PERCENT" ]]; then
    log_error "Disk usage is critical! Usage: ${DISK_USAGE}% >= ${DISK_THRESHOLD_PERCENT}%"
    FAILURES=$(( FAILURES + 1 ))
fi

# 2. SSL Certificate expiry & renewal check (schoolpay.et + api.schoolpay.et)
check_cert_domain() {
    local domain="$1"
    local cert_file="/etc/letsencrypt/live/${domain}/fullchain.pem"
    if [[ -f "$cert_file" ]]; then
        local expiry_date expiry_epoch current_epoch days_left
        expiry_date=$(openssl x509 -enddate -noout -in "$cert_file" | cut -d= -f2)
        expiry_epoch=$(date -d "$expiry_date" +%s)
        current_epoch=$(date +%s)
        days_left=$(( (expiry_epoch - current_epoch) / 86400 ))
        log "SSL Certificate ($cert_file) expires in: $days_left days (Threshold: $CERT_MIN_DAYS days)"
        if [[ "$days_left" -le "$CERT_MIN_DAYS" ]]; then
            log_error "SSL Certificate expiring soon for ${domain}! Days remaining: $days_left (<= $CERT_MIN_DAYS days)"
            FAILURES=$(( FAILURES + 1 ))
        fi
    elif command -v openssl >/dev/null 2>&1; then
        local remote_expiry remote_epoch current_epoch remote_days
        remote_expiry=$(echo | openssl s_client -servername "$domain" -connect "${domain}:443" 2>/dev/null | openssl x509 -noout -dates 2>/dev/null | grep notAfter | cut -d= -f2 || echo "")
        if [[ -n "$remote_expiry" ]]; then
            remote_epoch=$(date -d "$remote_expiry" +%s 2>/dev/null || echo 0)
            current_epoch=$(date +%s)
            remote_days=$(( (remote_epoch - current_epoch) / 86400 ))
            log "Remote SSL certificate for ${domain} expires in: $remote_days days"
            if [[ "$remote_days" -le "$CERT_MIN_DAYS" ]]; then
                log_error "Remote SSL Certificate expiring soon for ${domain}! Days remaining: $remote_days"
                FAILURES=$(( FAILURES + 1 ))
            fi
        fi
    fi
}

check_cert_domain "schoolpay.et"
check_cert_domain "api.schoolpay.et"

# Verify certbot renewal mechanism is configured
if command -v certbot >/dev/null 2>&1; then
    if ! (crontab -l 2>/dev/null || true) | grep -Fq "certbot renew" && \
       ! systemctl is-active --quiet certbot.timer 2>/dev/null; then
        log_error "Certbot auto-renewal cron/timer is NOT active!"
        FAILURES=$(( FAILURES + 1 ))
    fi
fi

# 3. Docker service check
if command -v systemctl >/dev/null 2>&1; then
    if ! systemctl is-active --quiet docker; then
        log_error "Docker service is NOT running!"
        FAILURES=$(( FAILURES + 1 ))
    else
        log "Docker service is active and running."
    fi
fi

# Reporting
if [[ $FAILURES -gt 0 ]]; then
    log_error "Health checks failed with $FAILURES alert(s)."
    if [[ -n "$ALERT_PING_URL" ]]; then
        curl -fsS --retry 3 --max-time 10 "${ALERT_PING_URL}/fail" >/dev/null 2>&1 || true
    fi
    SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    if [[ -x "${SCRIPT_DIR}/alert-notify.sh" ]]; then
        ENV_FILE="$ENV_FILE" "${SCRIPT_DIR}/alert-notify.sh" "Disk/Cert/Docker Check Failed" "Server check reported ${FAILURES} failure(s). Inspect journal/logs." || true
    fi
    exit 1
fi

log "All health, disk, and SSL certificate checks passed cleanly."
if [[ -n "$ALERT_PING_URL" ]]; then
    curl -fsS --retry 3 --max-time 10 "$ALERT_PING_URL" >/dev/null 2>&1 || true
fi
exit 0
