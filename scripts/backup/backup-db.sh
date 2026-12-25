#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Production Database Backup Script
# Target OS: Ubuntu 22.04 LTS (DigitalOcean Droplet)
#
# Features:
# - pg_dump custom format (-Fc), application public schema & flyway history
# - Client vs Server PostgreSQL major version pre-check
# - age public-key encryption (private key is NEVER stored on this server)
# - S3-compatible remote upload via rclone
# - Verification: pg_restore --list, size validation and encrypted readback
# - Grandfather-father-son retention: 7 daily, 4 weekly, 6 monthly
# - Safe deletion (never deletes newest, refuses if count < threshold)
# - File locking (flock), restrictive umask (077), trap cleanup
# - Dead-man's-switch healthchecks.io alerting
# - Supports --dry-run flag
# ==============================================================================

set -euo pipefail
umask 077

# Default configuration paths
ENV_FILE="${ENV_FILE:-/opt/schoolpay/.env.production}"
LOCK_FILE="${LOCK_FILE:-/var/lock/schoolpay-backup.lock}"
TEMP_DIR=""
DRY_RUN=false

# Parse command line flags
for arg in "$@"; do
    case "$arg" in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        *)
            echo "Usage: $0 [--dry-run]" >&2
            exit 2 ;;
    esac
done

log() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] $*"
}

log_error() {
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] [ERROR] $*" >&2
}

# Trap cleanup on exit
cleanup() {
    local exit_code=$?
    if [[ -n "${TEMP_DIR:-}" && -d "$TEMP_DIR" ]]; then
        rm -rf "$TEMP_DIR"
    fi
    if [[ $exit_code -ne 0 && "$DRY_RUN" == false ]]; then
        log_error "Backup failed with exit code $exit_code"
        if [[ -n "${HEALTHCHECK_PING_URL:-}" ]]; then
            curl -fsS --retry 3 --max-time 10 "${HEALTHCHECK_PING_URL}/fail" >/dev/null 2>&1 || true
        fi
    fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Ensure single instance via file lock
if [[ "$DRY_RUN" == false ]]; then
    exec 200>"$LOCK_FILE"
    if ! flock -n 200; then
        log_error "Another backup process is currently running. Exiting."
        exit 1
    fi
fi

if [[ "$DRY_RUN" == true ]]; then
    log "========================================================="
    log "DRY RUN MODE ENABLED - No files or remotes will be changed"
    log "========================================================="
fi

# Load environment file
if [[ -f "$ENV_FILE" ]]; then
    log "Loading environment variables from $ENV_FILE"
    # shellcheck source=/dev/null
    set -a
    source "$ENV_FILE"
    set +a
elif [[ "$DRY_RUN" == true ]]; then
    log "Notice: $ENV_FILE not found. Checking environment variables for dry-run plan."
    DB_BACKUP_URL="${DB_BACKUP_URL:-postgresql://postgres:placeholder@aws-0-eu-central-1.pooler.supabase.com:5432/postgres}"
    RCLONE_REMOTE="${RCLONE_REMOTE:-spaces:schoolpay-backups}"
    HEALTHCHECK_PING_URL="${HEALTHCHECK_PING_URL:-https://hc-ping.com/00000000-0000-0000-0000-000000000000}"
else
    log_error "Environment file not found at $ENV_FILE"
    exit 1
fi

# Validate AGE_PUBLIC_KEY (must come from environment, never documentation default)
EXAMPLE_AGE_KEY="age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p"
if [[ -z "${AGE_PUBLIC_KEY:-}" ]]; then
    log_error "SECURITY INTERLOCK: AGE_PUBLIC_KEY is missing or empty! Encryption cannot proceed."
    exit 1
fi
if [[ "${AGE_PUBLIC_KEY}" == "$EXAMPLE_AGE_KEY" ]]; then
    log_error "SECURITY INTERLOCK: AGE_PUBLIC_KEY is the insecure example key from age documentation ($EXAMPLE_AGE_KEY)!"
    log_error "Refusing execution. You must generate your own offline keypair using 'age-keygen'."
    exit 1
fi

# Validate required configuration
: "${DB_BACKUP_URL:=${DB_URL:-}}"
if [[ -z "${DB_BACKUP_URL:-}" ]]; then
    log_error "DB_BACKUP_URL (or DB_URL) is required. Must use DIRECT or SESSION pooler connection string."
    exit 1
fi

# Guard against transaction pooler (port 6543 on Supabase)
if [[ "$DB_BACKUP_URL" =~ :6543/ ]]; then
    log_error "Transaction pooler port 6543 detected! pg_dump requires a DIRECT or SESSION connection (port 5432)."
    exit 1
fi

: "${RCLONE_REMOTE:?RCLONE_REMOTE must be set (e.g. spaces:schoolpay-backups or b2:schoolpay-backups)}"
HEALTHCHECK_PING_URL="${HEALTHCHECK_PING_URL:-}"

TIMESTAMP=$(date -u +'%Y%m%d_%H%M%SZ')
DAY_OF_WEEK=$(date -u +'%u')   # 1=Monday, 7=Sunday
DAY_OF_MONTH=$(date -u +'%d')  # 01-31

BACKUP_NAME="schoolpay_prod_${TIMESTAMP}"
DUMP_FILE_NAME="${BACKUP_NAME}.dump"
ENCRYPTED_FILE_NAME="${BACKUP_NAME}.dump.age"

if [[ "$DRY_RUN" == true ]]; then
    log "[Tool Pre-flight Status]"
    for bin in pg_dump pg_restore psql age rclone cmp; do
        if command -v "$bin" >/dev/null 2>&1; then
            log "  ✓ Present: $bin"
        else
            log "  ! Missing from local PATH: $bin (required on production droplet)"
        fi
    done
    log "[Dry-Run Execution Plan]"
    log "  1. Run pg_dump -Fc --no-owner --no-privileges to temporary folder"
    log "  2. Verify archive structure using pg_restore --list (check catalog item count)"
    log "  3. Encrypt archive using age with public key: ${AGE_PUBLIC_KEY:0:20}..."
    log "  4. Scrub raw unencrypted dump from local disk immediately"
    log "  5. Upload encrypted archive to object storage: ${RCLONE_REMOTE}/daily/${ENCRYPTED_FILE_NAME}"
    log "  6. Verify remote upload bytes against local archive"
    if [[ "$DAY_OF_WEEK" == "7" ]]; then
        log "  7. Promote Sunday archive to: ${RCLONE_REMOTE}/weekly/${ENCRYPTED_FILE_NAME}"
    fi
    if [[ "$DAY_OF_MONTH" == "01" ]]; then
        log "  8. Promote 1st-of-month archive to: ${RCLONE_REMOTE}/monthly/${ENCRYPTED_FILE_NAME}"
    fi
    log "  9. Apply grandfather-father-son retention: prune > 7 daily, > 4 weekly, > 6 monthly (safe guard preserves newest)"
    log " 10. Ping healthchecks dead-man switch if configured"
    log "Dry-run execution plan printed successfully. Exiting without modifications."
    exit 0
fi

# Check required binaries in live execution mode
for bin in pg_dump pg_restore psql age rclone cmp; do
    if ! command -v "$bin" >/dev/null 2>&1; then
        log_error "Required tool '$bin' is not installed."
        case "$bin" in
            pg_*)
                log_error "Install PostgreSQL client 16+ via official PGDG repository:"
                log_error "  sudo sh -c 'echo \"deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main\" > /etc/apt/sources.list.d/pgdg.list'"
                log_error "  curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg"
                log_error "  sudo apt-get update && sudo apt-get install -y postgresql-client-16"
                ;;
            rclone)
                log_error "Install rclone via official install script:"
                log_error "  sudo -v ; curl https://rclone.org/install.sh | sudo bash"
                ;;
            age)
                log_error "Install age via package manager:"
                log_error "  sudo apt-get install -y age"
                ;;
        esac
        exit 1
    fi
done

# Version check: ensure pg_dump major version >= server major version
CLIENT_MAJOR=$(pg_dump --version | sed -E 's/.* \(PostgreSQL\) ([0-9]+).*/\1/' || echo "")
if [[ -z "$CLIENT_MAJOR" || ! "$CLIENT_MAJOR" =~ ^[0-9]+$ ]]; then
    CLIENT_MAJOR=$(pg_dump --version | grep -oE '[0-9]+' | head -n 1 || echo "")
fi

# Extract server major version using server_version_num (e.g. 160002 -> 16) or SHOW server_version (e.g. 16.2 -> 16)
SERVER_MAJOR=$(psql "$DB_BACKUP_URL" -t -A -c "SELECT current_setting('server_version_num')::integer / 10000;" 2>/dev/null || echo "")
if [[ -z "$SERVER_MAJOR" || ! "$SERVER_MAJOR" =~ ^[0-9]+$ ]]; then
    SERVER_MAJOR=$(psql "$DB_BACKUP_URL" -t -A -c "SHOW server_version;" 2>/dev/null | grep -oE '^[0-9]+' || echo "")
fi

if [[ -z "$SERVER_MAJOR" ]]; then
    log_error "Could not determine PostgreSQL server version from database connection."
    log_error "Verify connectivity to the database host, and verify that any special characters"
    log_error "in DB_BACKUP_URL (e.g. '@' -> '%40', ':' -> '%3A', '#' -> '%23') are URL-encoded."
    exit 1
fi

log "PostgreSQL Client Major: $CLIENT_MAJOR | Server Major: $SERVER_MAJOR"

if [[ "$CLIENT_MAJOR" -lt "$SERVER_MAJOR" ]]; then
    log_error "VERSION MISMATCH ERROR: pg_dump client major version ($CLIENT_MAJOR) is older than PostgreSQL server major version ($SERVER_MAJOR)."
    log_error "pg_dump from an older major version cannot dump from a newer PostgreSQL server."
    log_error "Upgrade postgresql-client to version $SERVER_MAJOR on Ubuntu 22.04 via the official PGDG repo:"
    log_error "  sudo sh -c 'echo \"deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main\" > /etc/apt/sources.list.d/pgdg.list'"
    log_error "  curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg"
    log_error "  sudo apt-get update && sudo apt-get install -y postgresql-client-$SERVER_MAJOR"
    exit 1
fi

# Create secure temporary directory
TEMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/schoolpay_backup_XXXXXX")
chmod 700 "$TEMP_DIR"

LOCAL_DUMP="${TEMP_DIR}/${DUMP_FILE_NAME}"
LOCAL_ENCRYPTED="${TEMP_DIR}/${ENCRYPTED_FILE_NAME}"

log "Starting database dump (custom format, restricted to application schema 'public')..."
# Restrict to public schema (application tables, sequences, flyway_schema_history)
# Excludes Supabase-managed internal schemas (auth, storage, graphql, realtime, vault)
# Exclude owner and privileges to ensure portability across PostgreSQL instances
pg_dump "$DB_BACKUP_URL" \
    --format=custom \
    --schema=public \
    --no-owner \
    --no-privileges \
    --file="$LOCAL_DUMP"

DUMP_SIZE=$(stat -c%s "$LOCAL_DUMP")
log "Database dump completed. Raw size: $(( DUMP_SIZE / 1024 / 1024 )) MB ($DUMP_SIZE bytes)"

if [[ "$DUMP_SIZE" -lt 10000 ]]; then
    log_error "Dump size is suspiciously small ($DUMP_SIZE bytes). Aborting."
    exit 1
fi

log "Verifying dump readability using pg_restore --list..."
RESTORE_LIST_LINES=$(pg_restore --list "$LOCAL_DUMP" | wc -l)
log "Integrity verified: $RESTORE_LIST_LINES schema items cataloged in archive"

if [[ "$RESTORE_LIST_LINES" -lt 50 ]]; then
    log_error "Archive contains fewer than 50 items. Incomplete backup! Aborting."
    exit 1
fi

log "Encrypting backup archive with age public key..."
age -r "$AGE_PUBLIC_KEY" -o "$LOCAL_ENCRYPTED" "$LOCAL_DUMP"
# Immediately scrub unencrypted dump from disk
rm -f "$LOCAL_DUMP"

ENCRYPTED_SIZE=$(stat -c%s "$LOCAL_ENCRYPTED")
log "Encryption complete. Encrypted size: $(( ENCRYPTED_SIZE / 1024 / 1024 )) MB"

# Verify each encrypted object before any pruning. Some remotes lack a common hash.
upload_verified() {
    local destination="${RCLONE_REMOTE}/$1/${ENCRYPTED_FILE_NAME}"
    rclone copyto --immutable "$LOCAL_ENCRYPTED" "$destination"
    if ! rclone cat "$destination" | cmp -s "$LOCAL_ENCRYPTED" -; then
        log_error "Encrypted $1 archive failed byte verification. Retention skipped."
        exit 1
    fi
    log "Verified $1 archive ($ENCRYPTED_SIZE bytes)"
}
upload_verified daily

# Grandfather-father-son copies:
# Weekly backup every Sunday (day 7)
if [[ "$DAY_OF_WEEK" == "7" ]]; then
    log "Promoting to weekly archive: ${RCLONE_REMOTE}/weekly/${ENCRYPTED_FILE_NAME}"
    upload_verified weekly
fi

# Monthly backup on 1st of every month
if [[ "$DAY_OF_MONTH" == "01" ]]; then
    log "Promoting to monthly archive: ${RCLONE_REMOTE}/monthly/${ENCRYPTED_FILE_NAME}"
    upload_verified monthly
fi

# ==============================================================================
# Retention Management
# Daily: Keep 7
# Weekly: Keep 4
# Monthly: Keep 6
# ==============================================================================
apply_retention() {
    local folder="$1"
    local keep_count="$2"
    local min_threshold="$3"

    log "Checking retention for ${RCLONE_REMOTE}/${folder} (keep latest $keep_count)..."
    
    # List backups sorted oldest to newest
    local -a BACKUP_LIST
    rclone lsf "${RCLONE_REMOTE}/${folder}" --files-only |
        LC_ALL=C grep -E '^schoolpay_prod_[0-9]{8}_[0-9]{6}Z[.]dump[.]age$' |
        LC_ALL=C sort -u > "$TEMP_DIR/list"
    mapfile -t BACKUP_LIST < "$TEMP_DIR/list"
    if [[ "${BACKUP_LIST[-1]}" != "$ENCRYPTED_FILE_NAME" ]]; then
        log_error "Verified archive is not newest in $folder. Refusing prune."
        exit 1
    fi
    local total_backups=${#BACKUP_LIST[@]}
    
    log "Found $total_backups backups in ${folder}"

    if [[ "$total_backups" -le "$min_threshold" ]]; then
        log "Backups in ${folder} ($total_backups) <= safe threshold ($min_threshold). Skipping deletion."
        return 0
    fi

    if [[ "$total_backups" -gt "$keep_count" ]]; then
        local delete_count=$(( total_backups - keep_count ))
        log "Pruning $delete_count old backup(s) from ${folder}..."
        for (( i=0; i<delete_count; i++ )); do
            local file_to_delete="${BACKUP_LIST[$i]}"
            # Safety check: NEVER delete the newest backup file
            if [[ "$file_to_delete" == "${BACKUP_LIST[-1]}" ]]; then
                log_error "Safety check triggered: attempted to delete newest backup $file_to_delete! Aborting prune."
                break
            fi
            log "Deleting remote backup: ${folder}/${file_to_delete}"
            rclone deletefile "${RCLONE_REMOTE}/${folder}/${file_to_delete}"
        done
    fi
}

apply_retention "daily" 7 3
if [[ "$DAY_OF_WEEK" == 7 ]]; then apply_retention "weekly" 4 2; fi
if [[ "$DAY_OF_MONTH" == 01 ]]; then apply_retention "monthly" 6 2; fi

# Dead-man's switch: Ping Healthchecks.io on success
if [[ -n "$HEALTHCHECK_PING_URL" ]]; then
    log "Pinging dead-man's switch healthcheck..."
    curl -fsS --retry 3 --max-time 10 "$HEALTHCHECK_PING_URL" >/dev/null 2>&1 || log_error "Failed to ping healthcheck URL"
fi

log "SchoolPay database backup finished successfully: ${ENCRYPTED_FILE_NAME}"
