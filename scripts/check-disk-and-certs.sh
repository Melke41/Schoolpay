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

# 2. SSL Certificate expiry check
if [[ -f "$CERT_PATH" ]]; then
    CERT_EXPIRY_DATE=$(openssl x509 -enddate -noout -in "$CERT_PATH" | cut -d= -f2)
    CERT_EXPIRY_EPOCH=$(date -d "$CERT_EXPIRY_DATE" +%s)
    CURRENT_EPOCH=$(date +%s)
    DAYS_LEFT=$(( (CERT_EXPIRY_EPOCH - CURRENT_EPOCH) / 86400 ))

    log "SSL Certificate ($CERT_PATH) expires in: $DAYS_LEFT days (Threshold: $CERT_MIN_DAYS days)"

    if [[ "$DAYS_LEFT" -le "$CERT_MIN_DAYS" ]]; then
        log_error "SSL Certificate expiring soon! Days remaining: $DAYS_LEFT (<= $CERT_MIN_DAYS days)"
        FAILURES=$(( FAILURES + 1 ))
    fi
else
    # Fallback to remote check if local cert path not yet generated
    if command -v openssl >/dev/null 2>&1; then
        REMOTE_EXPIRY=$(echo | openssl s_client -servername schoolpay.et -connect schoolpay.et:443 2>/dev/null | openssl x509 -noout -dates 2>/dev/null | grep notAfter | cut -d= -f2 || echo "")
        if [[ -n "$REMOTE_EXPIRY" ]]; then
            REMOTE_EPOCH=$(date -d "$REMOTE_EXPIRY" +%s 2>/dev/null || echo 0)
            CURRENT_EPOCH=$(date +%s)
            REMOTE_DAYS=$(( (REMOTE_EPOCH - CURRENT_EPOCH) / 86400 ))
            log "Remote SSL certificate expires in: $REMOTE_DAYS days"
            if [[ "$REMOTE_DAYS" -le "$CERT_MIN_DAYS" ]]; then
                log_error "Remote SSL Certificate expiring soon! Days remaining: $REMOTE_DAYS"
                FAILURES=$(( FAILURES + 1 ))
            fi
        fi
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
    exit 1
fi

log "All health, disk, and SSL certificate checks passed cleanly."
if [[ -n "$ALERT_PING_URL" ]]; then
    curl -fsS --retry 3 --max-time 10 "$ALERT_PING_URL" >/dev/null 2>&1 || true
fi
exit 0
