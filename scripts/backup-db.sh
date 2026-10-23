#!/usr/bin/env bash
# DEPRECATED: This script has been replaced with scripts/backup/backup-db.sh
# which performs pg_dump -Fc, age encryption, rclone upload, and verification.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "$SCRIPT_DIR/backup/backup-db.sh" "$@"
