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
        if [[ "$I_UNDERSTAND_TEMPORARY_KEY" == true ]]; then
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
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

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
            echo "  --i-understand-temporary-key  Permit disk storage and delete the disposable key on completion"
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

# Never erase an existing database. Use a new, isolated database for each attempt.
RUN_QUERY() {
    psql -X -v ON_ERROR_STOP=1 -t -A -d "$SCRATCH_DB_URL" -c "$1"
}
SCRATCH_NAME=$(RUN_QUERY "SELECT current_database()")
if [[ ! "$SCRATCH_NAME" =~ ^(schoolpay_restore_test|scratch_db)(_[a-zA-Z0-9]+)?$ ]]; then
    log_error "Use a dedicated database named schoolpay_restore_test or scratch_db."
    exit 1
fi
SAFE_ROLES=$(RUN_QUERY "SELECT count(*) FROM pg_roles r
  WHERE rolname IN ('schoolpay_app','schoolpay_guardian')
    AND NOT (rolsuper OR rolcanlogin OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication)
    AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member=r.oid)
    AND NOT EXISTS (SELECT FROM pg_namespace WHERE nspname='public' AND nspowner=r.oid)
    AND NOT EXISTS (SELECT FROM pg_database WHERE datname=current_database() AND datdba=r.oid)")
if [[ "$SAFE_ROLES" != 2 ]]; then
    log_error "Provision schoolpay_app and schoolpay_guardian as unprivileged NOLOGIN roles on the isolated cluster."
    exit 1
fi
EXISTING=$(RUN_QUERY "SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace")
if [[ "$EXISTING" != 0 ]]; then
    log_error "Scratch database must have an empty public schema. No objects were removed."
    exit 1
fi
TEMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/schoolpay_restore_XXXXXX")
chmod 700 "$TEMP_DIR"

log "Finding latest backup in ${RCLONE_REMOTE}/daily/ ..."
LATEST_BACKUP=$(rclone lsf "${RCLONE_REMOTE}/daily/" --files-only | LC_ALL=C sed -En '/^schoolpay_prod_[0-9]{8}_[0-9]{6}Z[.]dump[.]age$/p' | LC_ALL=C sort | tail -n 1)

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
if [[ "$I_UNDERSTAND_TEMPORARY_KEY" == true && -f "$KEY_FILE" ]]; then
    log "Decryption successful. Shredding key file immediately..."
    shred -u "$KEY_FILE" 2>/dev/null || rm -f "$KEY_FILE"
    log "Key destroyed."
fi

log "Validating decrypted archive catalog..."
CATALOG_COUNT=$(pg_restore --list "$DECRYPTED_DUMP" | wc -l)
log "Archive catalog verified: $CATALOG_COUNT objects found in archive."

log "Restoring into scratch database..."
# Restore to a pre-created empty public schema. Decode completely before executing any SQL.
pg_restore --list "$DECRYPTED_DUMP" | awk '!/ SCHEMA - public / && !/ COMMENT - SCHEMA public /' > "$TEMP_DIR/catalog"
pg_restore --exit-on-error --no-owner --no-privileges --use-list="$TEMP_DIR/catalog" \
    --file="$TEMP_DIR/restore.sql" "$DECRYPTED_DUMP"
# PostgreSQL 17 clients add this startup setting even for a PostgreSQL 16 archive.
if [[ $(RUN_QUERY "SHOW server_version_num") -lt 170000 ]]; then
    sed -i '1,20{/^SET transaction_timeout = 0;$/d;}' "$TEMP_DIR/restore.sql"
fi
psql -X --single-transaction -v ON_ERROR_STOP=1 -d "$SCRATCH_DB_URL" -f "$TEMP_DIR/restore.sql" > /dev/null
log "Restore completed. Running automated verification queries..."

SCHOOLS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM schools;")
ADMINS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM admins;")
STUDENTS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM students;")
FEES_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM fee_types;")
PAYMENTS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM payments;")
SUBS_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM subscriptions;")
FLYWAY_COUNT=$(RUN_QUERY "SELECT COUNT(*) FROM flyway_schema_history;")
LATEST_PAYMENT=$(RUN_QUERY "SELECT COALESCE(MAX(created_at)::text, 'None') FROM payments;")

# Integrity checks
ORPHAN_STUDENTS=$(RUN_QUERY "SELECT COUNT(*) FROM students WHERE school_id NOT IN (SELECT id FROM schools);")
ORPHAN_PAYMENTS=$(RUN_QUERY "SELECT COUNT(*) FROM payments WHERE school_id NOT IN (SELECT id FROM schools);")

echo ""
echo "======================================================================"
echo "                   SCHOOLPAY RESTORE DRILL REPORT                     "
echo "======================================================================"
FAILED_MIGRATIONS=$(RUN_QUERY "SELECT count(*) FROM flyway_schema_history WHERE NOT success;")
PAID_TOTAL=$(RUN_QUERY "SELECT coalesce(sum(amount),0) FROM payments WHERE status='PAID';")
PENDING_COUNT=$(RUN_QUERY "SELECT count(*) FROM payments WHERE status='PENDING';")
UNLINKED=$(RUN_QUERY "SELECT count(*) FROM payments p WHERE status='PAID' AND (NOT p.applied_to_charge OR NOT EXISTS (SELECT 1 FROM student_charges sc WHERE sc.id=p.charge_id AND sc.school_id=p.school_id AND sc.student_id=p.student_id AND sc.fee_type_id=p.fee_type_id));")
CLOSES=$(RUN_QUERY "SELECT count(*) FROM collection_closes;")
NOTICE_COUNT=$(RUN_QUERY "SELECT count(*) FROM receipt_notices;")
# A recovered database must never accept sessions from before the restore.
RUN_QUERY "UPDATE refresh_tokens SET is_revoked=true WHERE NOT is_revoked;" >/dev/null
LIVE_SESSIONS=$(RUN_QUERY "SELECT count(*) FROM refresh_tokens WHERE NOT is_revoked;")
MFA_ENROLLED=$(RUN_QUERY "SELECT count(*) FROM staff_factors WHERE confirmed;")
BAD_LINKS=$(RUN_QUERY "SELECT count(*) FROM students s LEFT JOIN parents p ON p.id=s.parent_id WHERE s.parent_id IS NOT NULL AND (s.is_active IS NOT TRUE OR p.is_active IS NOT TRUE OR p.phone IS DISTINCT FROM s.parent_phone);")
BAD_REVIEWS=$(RUN_QUERY "SELECT count(*) FROM correction_decisions d LEFT JOIN correction_requests r ON r.id=d.request_id AND r.school_id=d.school_id WHERE r.id IS NULL OR r.creator=d.reviewer OR r.creator<>d.creator;")
MISSING_POLICIES=$(RUN_QUERY "SELECT count(*) FROM (VALUES ('security_events'),('guardian_rechecks'),('correction_requests'),('correction_decisions')) t(name) WHERE NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid WHERE c.relnamespace='public'::regnamespace AND c.relname=t.name AND c.relrowsecurity AND p.polname='tenant_isolation');")
MISSING_SCOPES=$(RUN_QUERY "SELECT count(*) FROM (VALUES
    ('parents','guardian_self'), ('students','guardian_child'), ('schools','guardian_school'),
    ('fee_types','guardian_fees'), ('student_charges','guardian_charges'),
    ('payments','guardian_payments'), ('payment_journal','journal_school')
  ) expected(tbl,policy)
  WHERE NOT EXISTS (SELECT FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
    WHERE c.relnamespace='public'::regnamespace AND c.relname=tbl AND c.relrowsecurity
    AND p.polname=policy AND p.polcmd='r' AND p.polroles=ARRAY[
      CASE WHEN tbl='payment_journal' THEN 'schoolpay_app'::regrole::oid
           ELSE 'schoolpay_guardian'::regrole::oid END])")
JOURNAL_ROWS=$(RUN_QUERY "SELECT count(*) FROM payment_journal")
JOURNAL_ERRORS=$(RUN_QUERY "SELECT count(*) FROM payment_journal_mismatches")
JOURNAL_TRIGGERS=$(RUN_QUERY "SELECT count(*) FROM pg_trigger WHERE tgenabled IN ('O','A')
    AND ((tgrelid='public.payments'::regclass AND tgname='post_payment_principal')
      OR (tgrelid='public.payment_journal'::regclass AND tgname='immutable_payment_journal'))")
echo "Journal entries: $JOURNAL_ROWS. Mismatches: $JOURNAL_ERRORS. Enabled journal triggers: $JOURNAL_TRIGGERS."
echo "Missing guardian or journal policies: $MISSING_SCOPES."
echo "Backup File Restored: $LATEST_BACKUP"
echo "Target Scratch DB:    $SCRATCH_NAME"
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
echo "  - Paid principal ETB: $PAID_TOTAL"
echo "  - Pending payments:   $PENDING_COUNT"
echo "  - Day revisions:      $CLOSES"
echo "  - Receipt jobs:       $NOTICE_COUNT"
echo "  - Unallocated paid:   $UNLINKED"
echo "Latest Payment Timestamp: $LATEST_PAYMENT"
echo "----------------------------------------------------------------------"
echo "Integrity Checks:"
echo "  - Orphaned Students (FK violation): $ORPHAN_STUDENTS"
echo "  - Orphaned Payments (FK violation): $ORPHAN_PAYMENTS"
echo "======================================================================"

echo "Enrolled staff: $MFA_ENROLLED. Verify MFA key recovery separately."
echo "Live sessions: $LIVE_SESSIONS. Guardian mismatches: $BAD_LINKS. Invalid reviews: $BAD_REVIEWS. Missing policies: $MISSING_POLICIES."
FAILURES=0
if [[ "$MISSING_SCOPES" != 0 || "$JOURNAL_ERRORS" != 0 || "$JOURNAL_TRIGGERS" != 2 ]]; then
    echo "[FAIL] Investigate restored guardian policies and payment journal integrity."
    FAILURES=$(( FAILURES + 1 ))
fi
if [[ "$LIVE_SESSIONS" != 0 || "$BAD_LINKS" != 0 || "$BAD_REVIEWS" != 0 || "$MISSING_POLICIES" != 0 ]]; then
    echo "[FAIL] Resolve identity or review inconsistencies before resuming operations."
    FAILURES=$(( FAILURES + 1 ))
fi

if [[ "$FAILED_MIGRATIONS" != 0 || "$UNLINKED" != 0 ]]; then
    echo "[FAIL] Investigate migration or allocation differences."
    FAILURES=$(( FAILURES + 1 ))
fi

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
