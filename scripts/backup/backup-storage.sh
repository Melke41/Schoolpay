#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Supabase Storage (School Logos) Backup Script
# Backs up the 'school-assets' bucket (school-logos/*) via Supabase Storage API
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

if [[ -f "$ENV_FILE" ]]; then
    # shellcheck source=/dev/null
    set -a
    source "$ENV_FILE"
    set +a
elif [[ "$DRY_RUN" == true ]]; then
    SUPABASE_URL="${SUPABASE_URL:-https://placeholder.supabase.co}"
    SUPABASE_SERVICE_KEY="${SUPABASE_SERVICE_KEY:-placeholder-service-key}"
    RCLONE_REMOTE="${RCLONE_REMOTE:-spaces:schoolpay-backups}"
else
    log_error "Environment file not found at $ENV_FILE"
    exit 1
fi

: "${SUPABASE_URL:?SUPABASE_URL must be set in environment}"
: "${SUPABASE_SERVICE_KEY:?SUPABASE_SERVICE_KEY must be set in environment}"
: "${RCLONE_REMOTE:?RCLONE_REMOTE must be set in environment}"

if [[ "$DRY_RUN" == true ]]; then
    log "[Dry-Run Plan for Storage Backup]"
    log "  1. Query Supabase Storage REST API: ${SUPABASE_URL}/storage/v1/object/list/school-assets"
    log "  2. Download all logo assets with prefix 'school-logos/' using service role authorization"
    log "  3. Sync files to off-site object storage: ${RCLONE_REMOTE}/storage/school-logos/"
    log "Dry-run completed successfully."
    exit 0
fi

for bin in curl jq rclone; do
    if ! command -v "$bin" >/dev/null 2>&1; then
        log_error "Required tool '$bin' is not installed."
        exit 1
    fi
done

TEMP_DIR=$(mktemp -d /tmp/schoolpay_storage_XXXXXX)
chmod 700 "$TEMP_DIR"

log "Fetching object list from Supabase bucket 'school-assets' (prefix: school-logos) ..."
OBJECTS_JSON=$(curl -fsS -X POST "${SUPABASE_URL}/storage/v1/object/list/school-assets" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}" \
  -H "apikey: ${SUPABASE_SERVICE_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"prefix": "school-logos", "limit": 1000, "sortBy": {"column": "name", "order": "asc"}}' || echo "[]")

COUNT=$(echo "$OBJECTS_JSON" | jq 'length' 2>/dev/null || echo 0)
log "Found $COUNT logo objects."

if [[ "$COUNT" -gt 0 ]]; then
    echo "$OBJECTS_JSON" | jq -r '.[].name' | while read -r item_name; do
        if [[ -n "$item_name" && "$item_name" != "null" ]]; then
            TARGET_FILE="${TEMP_DIR}/${item_name}"
            mkdir -p "$(dirname "$TARGET_FILE")"
            log "Downloading: $item_name"
            curl -fsS -o "$TARGET_FILE" \
              "${SUPABASE_URL}/storage/v1/object/school-assets/school-logos/${item_name}" \
              -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}" \
              -H "apikey: ${SUPABASE_SERVICE_KEY}"
        fi
    done

    log "Syncing downloaded storage objects to ${RCLONE_REMOTE}/storage/school-logos/ ..."
    rclone sync "$TEMP_DIR" "${RCLONE_REMOTE}/storage/school-logos/"
    log "Storage backup complete. $COUNT files synchronized."
else
    log "No storage files found to backup."
fi
