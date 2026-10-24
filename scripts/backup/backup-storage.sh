#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Supabase Storage (School Logos) Backup Script
# Backs up the 'school-logos' bucket (school-logos/*) via Supabase Storage API
# Single Source of Truth: SupabaseConfig.java (bucket: school-logos)
# ==============================================================================

set -euo pipefail
umask 077

ENV_FILE="${ENV_FILE:-/opt/schoolpay/.env.production}"
DRY_RUN=false
TEMP_DIR=""

for arg in "$@"; do
    case "$arg" in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        *)
            ;;
    esac
done

log() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] $*"
}

log_error() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] [ERROR] $*" >&2
}

cleanup() {
    if [[ -n "${TEMP_DIR:-}" && -d "$TEMP_DIR" ]]; then
        rm -rf "$TEMP_DIR"
    fi
}
trap cleanup EXIT INT TERM

ping_healthcheck_fail() {
    local fail_url="${STORAGE_HEALTHCHECK_URL:-${HEALTHCHECK_PING_URL:-}}"
    if [[ -n "$fail_url" && "$DRY_RUN" == false ]]; then
        curl -fsS -m 10 --retry 3 "${fail_url}/fail" >/dev/null 2>&1 || true
    fi
}

if [[ -f "$ENV_FILE" ]]; then
    # shellcheck source=/dev/null
    set -a
    source "$ENV_FILE"
    set +a
elif [[ "$DRY_RUN" == true ]]; then
    SUPABASE_URL="${SUPABASE_URL:-https://placeholder.supabase.co}"
    SUPABASE_SERVICE_KEY="${SUPABASE_SERVICE_KEY:-placeholder-service-key}"
    RCLONE_REMOTE="${RCLONE_REMOTE:-spaces:schoolpay-backups}"
    STORAGE_BUCKET="${SUPABASE_STORAGE_BUCKET:-school-logos}"
else
    log_error "Environment file not found at $ENV_FILE"
    exit 1
fi

# Validate required variables
if [[ -z "${SUPABASE_URL:-}" ]]; then
    log_error "SUPABASE_URL must be set in environment or $ENV_FILE"
    ping_healthcheck_fail
    exit 1
fi

if [[ -z "${SUPABASE_SERVICE_KEY:-}" ]]; then
    log_error "SUPABASE_SERVICE_KEY must be set in environment or $ENV_FILE"
    ping_healthcheck_fail
    exit 1
fi

if [[ -z "${RCLONE_REMOTE:-}" ]]; then
    log_error "RCLONE_REMOTE must be set in environment or $ENV_FILE"
    ping_healthcheck_fail
    exit 1
fi

# Single Source of Truth matching backend SupabaseConfig.java & application.properties
STORAGE_BUCKET="${SUPABASE_STORAGE_BUCKET:-school-logos}"
STORAGE_PREFIX="school-logos"

if [[ "$DRY_RUN" == true ]]; then
    log "[Dry-Run Plan for Storage Backup]"
    log "  1. Query Supabase Storage REST API: ${SUPABASE_URL}/storage/v1/object/list/${STORAGE_BUCKET} (prefix: ${STORAGE_PREFIX})"
    log "  2. Download all logo assets with prefix '${STORAGE_PREFIX}/' using service role authorization"
    log "  3. Validate downloaded count equals listed count (must be > 0)"
    log "  4. Sync files to off-site object storage: ${RCLONE_REMOTE}/storage/${STORAGE_PREFIX}/"
    log "Dry-run completed successfully."
    exit 0
fi

for bin in curl jq rclone; do
    if ! command -v "$bin" >/dev/null 2>&1; then
        log_error "Required tool '$bin' is not installed."
        ping_healthcheck_fail
        exit 1
    fi
done

TEMP_DIR=$(mktemp -d /tmp/schoolpay_storage_XXXXXX)
chmod 700 "$TEMP_DIR"

log "Fetching object list from Supabase bucket '${STORAGE_BUCKET}' (prefix: ${STORAGE_PREFIX}) ..."
HTTP_RESPONSE=$(curl -sS -w "\n%{http_code}" -X POST "${SUPABASE_URL}/storage/v1/object/list/${STORAGE_BUCKET}" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}" \
  -H "apikey: ${SUPABASE_SERVICE_KEY}" \
  -H "Content-Type: application/json" \
  -d "{\"prefix\": \"${STORAGE_PREFIX}\", \"limit\": 1000, \"sortBy\": {\"column\": \"name\", \"order\": \"asc\"}}") || {
    log_error "Failed to query Supabase Storage API."
    ping_healthcheck_fail
    exit 1
}

HTTP_STATUS=$(echo "$HTTP_RESPONSE" | tail -n 1)
OBJECTS_JSON=$(echo "$HTTP_RESPONSE" | sed '$d')

if [[ "$HTTP_STATUS" -ne 200 ]]; then
    log_error "Supabase Storage API returned HTTP $HTTP_STATUS: $OBJECTS_JSON"
    ping_healthcheck_fail
    exit 1
fi

COUNT=$(echo "$OBJECTS_JSON" | jq 'length' 2>/dev/null || echo 0)
log "Found $COUNT storage objects in bucket '${STORAGE_BUCKET}'."

# REQUIREMENT: Fail and ping fail URL if zero objects are listed
if [[ "$COUNT" -le 0 ]]; then
    log_error "CRITICAL: Zero storage objects listed in bucket '${STORAGE_BUCKET}'. Expected at least one school logo!"
    ping_healthcheck_fail
    exit 1
fi

DOWNLOADED_COUNT=0

echo "$OBJECTS_JSON" | jq -r '.[].name' | while read -r item_name; do
    if [[ -n "$item_name" && "$item_name" != "null" ]]; then
        TARGET_FILE="${TEMP_DIR}/${item_name}"
        mkdir -p "$(dirname "$TARGET_FILE")"
        log "Downloading: $item_name"
        curl -fsS -o "$TARGET_FILE" \
          "${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${STORAGE_PREFIX}/${item_name}" \
          -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}" \
          -H "apikey: ${SUPABASE_SERVICE_KEY}"
    fi
done

# Count successfully downloaded files on disk
DOWNLOADED_COUNT=$(find "$TEMP_DIR" -type f | wc -l)
log "Downloaded $DOWNLOADED_COUNT files out of $COUNT listed objects."

# REQUIREMENT: Fail and ping fail URL if downloaded count != listed count
if [[ "$DOWNLOADED_COUNT" -ne "$COUNT" ]]; then
    log_error "MISMATCH ERROR: Downloaded count ($DOWNLOADED_COUNT) does not match listed count ($COUNT)!"
    ping_healthcheck_fail
    exit 1
fi

log "Syncing downloaded storage objects to ${RCLONE_REMOTE}/storage/${STORAGE_PREFIX}/ ..."
rclone sync "$TEMP_DIR" "${RCLONE_REMOTE}/storage/${STORAGE_PREFIX}/"
log "Storage backup complete. $DOWNLOADED_COUNT files synchronized to remote."

# Ping success if healthcheck URL configured
PING_URL="${STORAGE_HEALTHCHECK_URL:-${HEALTHCHECK_PING_URL:-}}"
if [[ -n "$PING_URL" ]]; then
    curl -fsS -m 10 --retry 3 "$PING_URL" >/dev/null 2>&1 || true
    log "Healthcheck ping sent successfully."
fi
