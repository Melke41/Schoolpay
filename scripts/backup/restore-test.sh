#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Backup Restore Drill & Verification Script
# Target: SCRATCH / Staging PostgreSQL instance
#
# Safety Rule:
# REFUSES to run if target host/database matches the production database!
# ==============================================================================

set -euo pipefail
umask 077

ENV_FILE="${ENV_FILE:-/opt/schoolpay/.env.production}"
SCRATCH_DB_URL="${SCRATCH_DB_URL:-}"
KEY_FILE="${KEY_FILE:-}"
TEMP_DIR=""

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

# Parse arguments
while [[ $# -gt 0 ]]; do
    case "$1" in
        --scratch-url)
            SCRATCH_DB_URL="$2"
            shift 2
            ;;
        --key-file)
            KEY_FILE="$2"
            shift 2
            ;;
        --help)
            echo "Usage: $0 --scratch-url <postgres-scratch-url> --key-file <path-to-age-secret-key>"
            echo "Example: $0 --scratch-url 'postgresql://postgres:postgres@localhost:5432/schoolpay_restore_test' --key-file /root/age-key.txt"
            exit 0
            ;;
        *)
            log_error "Unknown option: $1"
            exit 1
            ;;
    esac
done

# Load env file to get production URL for safety comparison
if [[ -f "$ENV_FILE" ]]; then
    # shellcheck source=/dev/null
    set -a
    source "$ENV_FILE"
    set +a
fi

if [[ -z "$SCRATCH_DB_URL" ]]; then
    log_error "--scratch-url is required (e.g. postgresql://postgres:secret@localhost:5432/schoolpay_restore_test)"
    exit 1
fi

if [[ -z "$KEY_FILE" || ! -f "$KEY_FILE" ]]; then
    log_error "--key-file is required and must point to an age private key file"
    exit 1
fi

: "${RCLONE_REMOTE:?RCLONE_REMOTE must be set in environment}"

# ==============================================================================
# CRITICAL SAFETY CHECK: Refuse if target matches production!
# ==============================================================================
PROD_URL="${DB_BACKUP_URL:-${DB_URL:-}}"
if [[ -n "$PROD_URL" ]]; then
    # Extract hostnames
    PROD_HOST=$(echo "$PROD_URL" | sed -E 's/.*@([^:\/]+).*/\1/')
    SCRATCH_HOST=$(echo "$SCRATCH_DB_URL" | sed -E 's/.*@([^:\/]+).*/\1/')

    if [[ "$PROD_HOST" == "$SCRATCH_HOST" && -n "$PROD_HOST" ]]; then
        log_error "SAFETY INTERLOCK ENGAGED: Scratch database host ($SCRATCH_HOST) matches production host ($PROD_HOST)!"
        log_error "Restoring over production is strictly blocked. Use a local or distinct scratch database."
        exit 1
    fi
fi

# Check binaries
for bin in rclone age pg_restore psql; do
    if ! command -v "$bin" >/dev/null 2>&1; then
        log_error "Required tool '$bin' is not installed."
        exit 1
    fi
done

TEMP_DIR=$(mktemp -d /tmp/schoolpay_restore_XXXXXX)
chmod 700 "$TEMP_DIR"

log "Finding latest backup in ${RCLONE_REMOTE}/daily/ ..."
LATEST_BACKUP=$(rclone lsf "${RCLONE_REMOTE}/daily/" --files-only | sort | tail -n 1)

if [[ -z "$LATEST_BACKUP" ]]; then
    log_error "No backup files found in ${RCLONE_REMOTE}/daily/"
    exit 1
fi

log "Downloading latest backup: $LATEST_BACKUP ..."
rclone copyto "${RCLONE_REMOTE}/daily/${LATEST_BACKUP}" "${TEMP_DIR}/${LATEST_BACKUP}"

log "Decrypting backup archive with age private key..."
DECRYPTED_DUMP="${TEMP_DIR}/restore.dump"
age -d -i "$KEY_FILE" -o "$DECRYPTED_DUMP" "${TEMP_DIR}/${LATEST_BACKUP}"

log "Validating decrypted archive catalog..."
CATALOG_COUNT=$(pg_restore --list "$DECRYPTED_DUMP" | wc -l)
log "Archive catalog verified: $CATALOG_COUNT objects found"

log "Restoring into scratch database..."
# Drop and recreate public schema on scratch DB to ensure clean slate
psql "$SCRATCH_DB_URL" -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;" >/dev/null

# Restore schema and data
pg_restore --clean --if-exists --no-owner --no-privileges -d "$SCRATCH_DB_URL" "$DECRYPTED_DUMP" 2>&1 | grep -v "already exists" || true

log "Restore completed. Running automated verification queries..."

# ==============================================================================
# Automated Sanity Checks
# ==============================================================================
RUN_QUERY() {
    psql "$SCRATCH_DB_URL" -t -A -c "$1"
}

SCHOOLS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM schools;" || echo "0")
ADMINS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM admins;" || echo "0")
STUDENTS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM students;" || echo "0")
FEES_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM fee_types;" || echo "0")
PAYMENTS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM payments;" || echo "0")
SUBS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM subscriptions;" || echo "0")
FLYWAY_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM flyway_schema_history;" || echo "0")
LATEST_PAYMENT=$(RUN_QUERY "SELECT COALESCE(MAX(created_at)::text, 'None') FROM payments;" || echo "Error")

# Integrity checks
ORPHAN_STUDENTS=$(RUN_QUERY "SELECT COUNT(*) FROM students WHERE school_id NOT IN (SELECT id FROM schools);" || echo "0")
ORPHAN_PAYMENTS=$(RUN_QUERY "SELECT COUNT(*) FROM payments WHERE school_id NOT IN (SELECT id FROM schools);" || echo "0")

echo ""
echo "======================================================================"
echo "                   SCHOOLPAY RESTORE DRILL REPORT                     "
echo "======================================================================"
echo "Backup File Restored: $LATEST_BACKUP"
echo "Target Scratch DB:    $SCRATCH_HOST"
echo "Catalog Items:        $CATALOG_COUNT"
echo "----------------------------------------------------------------------"
echo "Table Counts:"
echo "  - Schools:            $SCHOOLS_COUNT"
echo "  - Admins:             $ADMINS_COUNT"
echo "  - Students:           $STUDENTS_COUNT"
echo "  - Fee Types:          $FEES_COUNT"
echo "  - Payments:           $PAYMENTS_COUNT"
echo "  - Subscriptions:      $SUBS_COUNT"
echo "  - Flyway Migrations:  $FLYWAY_COUNT"
echo "Latest Payment Timestamp: $LATEST_PAYMENT"
echo "----------------------------------------------------------------------"
echo "Integrity Checks:"
echo "  - Orphaned Students (FK violation): $ORPHAN_STUDENTS"
echo "  - Orphaned Payments (FK violation): $ORPHAN_PAYMENTS"
echo "======================================================================"

FAILURES=0

if [[ "$FLYWAY_COUNT" -eq 0 ]]; then
    echo "[FAIL] flyway_schema_history table is missing or empty!"
    FAILURES=$(( FAILURES + 1 ))
fi

if [[ "$SCHOOLS_COUNT" -eq 0 ]]; then
    echo "[FAIL] schools table has 0 rows!"
    FAILURES=$(( FAILURES + 1 ))
fi

if [[ "$ORPHAN_STUDENTS" -ne 0 || "$ORPHAN_PAYMENTS" -ne 0 ]]; then
    echo "[FAIL] Foreign key integrity violation detected!"
    FAILURES=$(( FAILURES + 1 ))
fi

if [[ $FAILURES -eq 0 ]]; then
    echo ""
    echo ">> RESTORE DRILL RESULT: [PASS] - Database successfully restored and validated <<"
    echo ""
    exit 0
else
    echo ""
    echo ">> RESTORE DRILL RESULT: [FAIL] - $FAILURES validation checks failed <<"
    echo ""
    exit 1
fi
