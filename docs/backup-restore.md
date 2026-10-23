# SchoolPay — Database Backup & Disaster Recovery Guide

## 1. Overview & Recovery Objectives

| Metric | Target | Notes |
|---|---|---|
| **Recovery Point Objective (RPO)** | **24 hours** | Backups execute daily at 01:30 Africa/Addis_Ababa. Maximum data loss in a total catastrophic event is 24h. |
| **Recovery Time Objective (RTO)** | **< 45 minutes** | Time required to download, decrypt, and restore into a fresh database. |
| **Encryption Standard** | **`age` (X25519)** | Asymmetric encryption. Only public key is on the droplet; private key is offline. |
| **Off-Site Storage** | **S3-compatible (Backblaze B2 / DO Spaces)** | Geographically isolated from application servers. |
| **Retention Policy** | **7 Daily, 4 Weekly, 6 Monthly** | Managed automatically with safe threshold safeguards. |

---

## 2. Supabase Plan Capabilities vs Independent Backups

| Feature | Supabase Free Tier | Supabase Pro ($25/mo) | SchoolPay Independent Dumps |
|---|---|---|---|
| **Daily Backups** | 7 days retention (no SLA) | 7 days automated daily | **7 daily, 4 weekly, 6 monthly** |
| **Point-In-Time-Recovery (PITR)** | ❌ Not available | Optional add-on ($100/mo, down to second) | ❌ Not included (24h RPO) |
| **Off-Site Storage** | Stored inside Supabase AWS infra | Stored inside Supabase AWS infra | **Independently hosted in Backblaze/DO Spaces** |
| **Encrypted with Customer Key** | ❌ Vendor managed | ❌ Vendor managed | **✅ `age` asymmetric key (offline private key)** |
| **Ransomware / Account Lockout Defense** | ❌ Account compromise wipes DB & backups | ❌ Account compromise wipes DB & backups | **✅ Immutably preserved on independent remote** |

> [!IMPORTANT]
> **Production Upgrade Recommendation:**
> Before real money flows through SchoolPay, upgrade Supabase to the **Pro Plan**. The Free Tier pauses inactive databases and offers no SLA. However, **independent daily backups via `scripts/backup/backup-db.sh` remain strictly required even on Pro**, ensuring vendor neutrality, off-site sovereignty, and defense against catastrophic credential compromise.

---

## 3. Cryptographic Key Architecture

SchoolPay uses [age encryption](https://github.com/FiloSottile/age) for backup security.

### Generating Keys (Run on developer offline machine, NEVER on production server)
```bash
# Install age (Windows: winget install FiloSottile.age, macOS: brew install age, Linux: apt install age)
age-keygen -o schoolpay-backup-key.txt
```
Output format:
```
# created: 2026-10-23T20:00:00Z
# public key: age1ql3...
AGE-SECRET-KEY-1...
```

### Key Distribution
- **Public Key (`age1ql3...`)**: Placed in `/opt/schoolpay/.env.production` on the droplet as `AGE_PUBLIC_KEY`.
- **Private Key (`AGE-SECRET-KEY-1...`)**:
  - Saved in the company password manager (1Password / Bitwarden).
  - Saved on an offline encrypted USB drive in a secure safe.
  - **NEVER** stored on the DigitalOcean droplet. Even if the droplet is completely compromised, the attacker cannot read any historical or current backup archives.

---

## 4. Disaster Recovery Scenarios

### Scenario A: Complete Database Catastrophe (Full Restore)

To restore the full database into a fresh PostgreSQL instance:

```bash
# 1. Download the latest backup from remote object storage
rclone copyto spaces:schoolpay-backups/daily/schoolpay_prod_YYYYMMDD_HHMMSSZ.dump.age /tmp/latest.dump.age

# 2. Decrypt the archive using your offline private key
age -d -i /path/to/schoolpay-backup-key.txt -o /tmp/restored.dump /tmp/latest.dump.age

# 3. Restore schema, tables, and data into target database
# Note: Use session pooler or direct connection (never transaction pooler port 6543)
pg_restore \
    --clean \
    --if-exists \
    --no-owner \
    --no-privileges \
    -d "postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres" \
    /tmp/restored.dump

# 4. Clean up decrypted dump from disk
shred -u /tmp/restored.dump
```

---

### Scenario B: Single Table Restore (e.g. Accidental Truncate of `students`)

To restore a single table without impacting other tables:

```bash
# 1. Decrypt archive to temporary file
age -d -i /path/to/key.txt -o /tmp/restore.dump /tmp/latest.dump.age

# 2. Restore ONLY the specified table
pg_restore \
    --clean \
    --if-exists \
    --no-owner \
    --no-privileges \
    -t students \
    -d "$DATABASE_URL" \
    /tmp/restore.dump

# 3. Shred temporary dump
shred -u /tmp/restore.dump
```

---

### Scenario C: "Oops a School Admin Deleted Data" Recovery

When a school admin accidentally deletes or corrupts records (e.g. students or fee configurations), do **NOT** overwrite the entire production database.

1. **Restore into a local scratch database**:
   ```bash
   ./scripts/backup/restore-test.sh --scratch-url "postgresql://postgres:postgres@localhost:5432/scratch_db" --key-file /path/to/key.txt
   ```
2. **Export the specific school's records from the scratch database**:
   ```sql
   -- In scratch_db: export deleted students for School ID 3
   COPY (
       SELECT * FROM students 
       WHERE school_id = 3 AND is_active = true
   ) TO '/tmp/school3_students.csv' WITH CSV HEADER;
   ```
3. **Inspect the diff and safely re-insert into production**:
   ```sql
   -- Create a temp staging table in production
   CREATE TEMP TABLE students_recovery (LIKE students INCLUDING ALL);
   COPY students_recovery FROM '/tmp/school3_students.csv' WITH CSV HEADER;

   -- Insert only missing records
   INSERT INTO students
   SELECT * FROM students_recovery
   ON CONFLICT (id) DO NOTHING;
   ```

---

## 5. Supabase Storage Backup (School Logos)

School logos are stored in Supabase Storage under the bucket `school-assets` (paths `school-logos/{schoolId}/`).

### Storage Backup Script / Command
Using the Supabase Storage REST API with the `SUPABASE_SERVICE_KEY`:

```bash
#!/usr/bin/env bash
# scripts/backup/backup-storage.sh
set -euo pipefail

: "${SUPABASE_URL:?Must be set}"
: "${SUPABASE_SERVICE_KEY:?Must be set}"
BACKUP_DIR="/tmp/schoolpay_storage_$(date +%Y%m%d)"
mkdir -p "$BACKUP_DIR"

# List all objects in school-assets bucket
OBJECTS=$(curl -s -X POST "${SUPABASE_URL}/storage/v1/object/list/school-assets" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"prefix": "school-logos", "limit": 1000}')

# Download each file
echo "$OBJECTS" | jq -r '.[].name' | while read -r file; do
    if [[ -n "$file" && "$file" != "null" ]]; then
        echo "Backing up: $file"
        curl -s -o "${BACKUP_DIR}/$(basename "$file")" \
          "${SUPABASE_URL}/storage/v1/object/school-assets/school-logos/${file}" \
          -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}"
    fi
done

# Sync to off-site object storage
rclone copy "$BACKUP_DIR" "${RCLONE_REMOTE}/storage/"
rm -rf "$BACKUP_DIR"
```

---

## 6. What is NOT Covered by Database Dumps
- Active WebSocket connections or in-flight HTTP requests.
- Refresh tokens generated after the backup timestamp (users will be asked to re-login once).
- SMS history logs that occurred between 01:30 AM and disaster moment.

---

## 7. Monthly Restore-Drill Checklist

Conduct this drill on the 1st of every month:

- [ ] **Step 1:** Download the latest monthly backup (`schoolpay_prod_...dump.age`) from object storage.
- [ ] **Step 2:** Retrieve private age key from the offline password manager.
- [ ] **Step 3:** Run `./scripts/backup/restore-test.sh --scratch-url "..." --key-file "..."`.
- [ ] **Step 4:** Verify `RESTORE DRILL REPORT` displays all green `[PASS]` checks.
- [ ] **Step 5:** Verify row counts for `schools`, `students`, and `payments` match expected growth.
- [ ] **Step 6:** Verify foreign key queries report 0 orphaned records.
- [ ] **Step 7:** Document the test date and results in company operations log.
- [ ] **Step 8:** Shred all decrypted scratch dumps and lock private key back into vault.
