#!/usr/bin/env bash
# ==============================================================================
# Test Script: Verify AGE_PUBLIC_KEY refusal in backup-db.sh
# Proves that backup-db.sh strictly refuses to run if AGE_PUBLIC_KEY is missing
# or set to the age documentation example key.
# ==============================================================================

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_SCRIPT="${SCRIPT_DIR}/backup-db.sh"
EXAMPLE_KEY="age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p"
TEST_PASS=0
TEST_FAIL=0

assert_fails() {
    local desc="$1"
    shift
    if "$@" >/dev/null 2>&1; then
        echo "FAIL: $desc (Expected failure, but command succeeded)"
        TEST_FAIL=$(( TEST_FAIL + 1 ))
    else
        echo "PASS: $desc (Refused as expected)"
        TEST_PASS=$(( TEST_PASS + 1 ))
    fi
}

assert_succeeds() {
    local desc="$1"
    shift
    if "$@" >/dev/null 2>&1; then
        echo "PASS: $desc"
        TEST_PASS=$(( TEST_PASS + 1 ))
    else
        echo "FAIL: $desc (Expected success, but command failed)"
        TEST_FAIL=$(( TEST_FAIL + 1 ))
    fi
}

echo "Testing AGE_PUBLIC_KEY validation in backup-db.sh..."

# Test 1: Empty AGE_PUBLIC_KEY in dry-run
assert_fails "Refuse when AGE_PUBLIC_KEY is empty" \
    env -i PATH="$PATH" ENV_FILE=/dev/null bash "$BACKUP_SCRIPT" --dry-run

# Test 2: Hardcoded example key in dry-run
assert_fails "Refuse when AGE_PUBLIC_KEY is example documentation key" \
    env -i PATH="$PATH" ENV_FILE=/dev/null AGE_PUBLIC_KEY="$EXAMPLE_KEY" bash "$BACKUP_SCRIPT" --dry-run

# Test 3: Valid key in dry-run
VALID_MOCK_KEY="age1u76g2n85lww7t40v26lpx8n0z23g67m8872n7nflw55p0l295e8ssx9g0g"
assert_succeeds "Accept valid custom AGE_PUBLIC_KEY in dry-run" \
    env -i PATH="$PATH" ENV_FILE=/dev/null AGE_PUBLIC_KEY="$VALID_MOCK_KEY" bash "$BACKUP_SCRIPT" --dry-run

assert_fails "Refuse misspelled dry run flag" \
    env -i PATH="$PATH" ENV_FILE=/dev/null AGE_PUBLIC_KEY="$VALID_MOCK_KEY" bash "$BACKUP_SCRIPT" --dryrun --dry-run

echo ""
echo "Results: $TEST_PASS passed, $TEST_FAIL failed."

if [[ "$TEST_FAIL" -gt 0 ]]; then
    exit 1
fi
exit 0
