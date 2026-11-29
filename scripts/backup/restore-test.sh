#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Disaster Recovery & Automated Restore Drill Script
# Validates backup integrity and decryptability by executing a trial restore
# into an isolated scratch/temporary PostgreSQL database.
#
# Preferred Execution: Run this drill on a temporary separate droplet or
# dev machine that is destroyed afterwards, NOT on the production droplet.
# ==============================================================================

set -euo pipefail
umask 077

ENV_FILE="${ENV_FILE:-/opt/schoolpay/.env.production}"
SCRATCH_DB_URL="${SCRATCH_DB_URL:-}"
KEY_FILE="${KEY_FILE:-}"
ALLOW_DISK_KEY=false
I_UNDERSTAND_TEMPORARY_KEY=false
TEMP_DIR=""

log() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] $*"
}

log_error() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] [ERROR] $*" >&2
}

cleanup() {
    local exit_code=$?
    if [[ -n "${TEMP_DIR:-}" && -d "$TEMP_DIR" ]]; then
        rm -rf "$TEMP_DIR"
    fi
    if [[ -n "${KEY_FILE:-}" && -f "$KEY_FILE" ]]; then
        if [[ "$I_UNDERSTAND_TEMPORARY_KEY" == true || "$ALLOW_DISK_KEY" == true ]]; then
            log "Securely shredding private key file at $KEY_FILE..."
            shred -u "$KEY_FILE" 2>/dev/null || rm -f "$KEY_FILE"
            log "Key file shredded and unlinked."
        fi
    fi
    if [[ "$exit_code" -ne 0 ]]; then
        local ping_url="${RESTORE_HEALTHCHECK_URL:-${HEALTHCHECK_PING_URL:-}}"
        if [[ -n "$ping_url" ]]; then
            curl -fsS --retry 3 --max-time 10 "${ping_url}/fail" >/dev/null 2>&1 || true
        fi
        local script_dir
        script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
        if [[ -x "${script_dir}/../alert-notify.sh" ]]; then
            ENV_FILE="$ENV_FILE" "${script_dir}/../alert-notify.sh" "Backup Restore Drill FAILED" "Automated restore-test.sh exited with code ${exit_code}." || true
        fi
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
        --allow-disk-key)
            ALLOW_DISK_KEY=true
            shift
            ;;
        --i-understand-temporary-key)
            I_UNDERSTAND_TEMPORARY_KEY=true
            ALLOW_DISK_KEY=true
            shift
            ;;
        --help)
            echo "Usage: $0 --scratch-url <postgres-scratch-url> --key-file <path-to-age-secret-key> [options]"
            echo ""
            echo "Options:"
            echo "  --scratch-url                 Connection URL for the scratch PostgreSQL database"
            echo "  --key-file                    Path to the age private key file"
            echo "  --allow-disk-key              Permit key file stored on disk rather than tmpfs (/dev/shm or /run/user/*)"
            echo "  --i-understand-temporary-key  Deprecated alias for --allow-disk-key (shreds key on completion)"
            exit 0
            ;;
        *)
            log_error "Unknown argument: $1"
            exit 1
            ;;
    esac
done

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
    log_error "--key-file is required and must point to an existing age private key file"
    exit 1
fi

REAL_KEY_PATH=$(realpath "$KEY_FILE" 2>/dev/null || readlink -f "$KEY_FILE" 2>/dev/null || echo "$KEY_FILE")

# Refuse if key file is under /root or /opt/schoolpay
if [[ "$REAL_KEY_PATH" =~ ^/root(/|$) || "$REAL_KEY_PATH" =~ ^/opt/schoolpay(/|$) ]]; then
    log_error "SECURITY INTERLOCK ENGAGED: Private age key must NEVER reside under /root or /opt/schoolpay ($REAL_KEY_PATH)!"
    log_error "Preferred option: Run the restore drill on a temporary separate droplet destroyed afterwards."
    exit 1
fi

# REQUIREMENT: Key file must be on tmpfs (/dev/shm or /run/user/*) unless --allow-disk-key is passed
IS_TMPFS=false
if [[ "$REAL_KEY_PATH" =~ ^/dev/shm(/|$) || "$REAL_KEY_PATH" =~ ^/run/user(/|$) ]]; then
    IS_TMPFS=true
fi

if [[ "$IS_TMPFS" != true && "$ALLOW_DISK_KEY" != true ]]; then
    log_error "SECURITY INTERLOCK: The private key file is not on a tmpfs RAM disk ($REAL_KEY_PATH)."
    log_error "To avoid key persistence to physical disk, store key in /dev/shm/ or /run/user/<uid>/."
    log_error "To override on an isolated disposable test machine, pass: --allow-disk-key"
    exit 1
fi

: "${RCLONE_REMOTE:?RCLONE_REMOTE must be set in environment or $ENV_FILE}"

# ==============================================================================
# CRITICAL SAFETY CHECK: Refuse if target matches production!
# ==============================================================================
PROD_URL="${DB_BACKUP_URL:-${DB_URL:-}}"
if [[ -n "$PROD_URL" ]]; then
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

# Immediately destroy temporary key once decrypted
if [[ "$ALLOW_DISK_KEY" == true && -f "$KEY_FILE" ]]; then
    log "Decryption successful. Shredding key file immediately..."
    shred -u "$KEY_FILE" 2>/dev/null || rm -f "$KEY_FILE"
    log "Key destroyed."
fi

log "Validating decrypted archive catalog..."
CATALOG_COUNT=$(pg_restore --list "$DECRYPTED_DUMP" | wc -l)
log "Archive catalog verified: $CATALOG_COUNT objects found in archive."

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
echo "Target Scratch DB:    $SCRATCH_DB_URL"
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
    if [[ -n "${RESTORE_HEALTHCHECK_URL:-}" ]]; then
        curl -fsS --retry 3 --max-time 10 "$RESTORE_HEALTHCHECK_URL" >/dev/null 2>&1 || true
    fi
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
