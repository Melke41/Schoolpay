# SchoolPay — Database Backup & Disaster Recovery Guide

## 1. Overview & Recovery Objectives

The daily dump alone misses the five-minute data-loss target in the launch plan. Configure and test point-in-time recovery or equivalent continuous archiving before launch. The targets and provider details below are historical planning assumptions. Verify current service terms independently.

| Metric | Target | Notes |
|---|---|---|
| **Recovery Point Objective (RPO)** | **24 hours** | Backups execute daily at 01:30 Africa/Addis_Ababa (22:30 UTC). Maximum data loss in a total catastrophic event is 24h. |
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

## 3. Server Tool Prerequisites (Ubuntu 22.04 LTS)

### 3.1 Install PostgreSQL Client 16+ via Official PGDG Repo
The `pg_dump` client major version must match or exceed the server's major version (PostgreSQL 16):
```bash
# Add official PostgreSQL repository
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
sudo apt-get update
sudo apt-get install -y postgresql-client-16
```

### 3.2 Install `age` Encryption Tool
```bash
sudo apt-get update && sudo apt-get install -y age
```

### 3.3 Install `rclone` via Official Installation Method
Do NOT use outdated distribution packages. Use the official rclone install script:
```bash
sudo -v ; curl https://rclone.org/install.sh | sudo bash
```
Configure your remote object storage:
```bash
rclone config
# Name: spaces (or b2)
# Type: s3
# Provider: DigitalOcean (or Backblaze)
# Enter access_key_id, secret_access_key, and endpoint
```

---

## 4. Connection String & URL-Encoding Rules

The backup script connects directly via `DB_BACKUP_URL` (DIRECT or SESSION pooler on port 5432, **never** transaction pooler port 6543).

> [!WARNING]
> **Special Characters in Database Passwords:**
> If the Supabase password contains special characters, they **must be percent-encoded (URL-encoded)**:
> - `@` $\rightarrow$ `%40`
> - `:` $\rightarrow$ `%3A`
> - `/` $\rightarrow$ `%2F`
> - `#` $\rightarrow$ `%23`
> - `%` $\rightarrow$ `%25`
> - `!` $\rightarrow$ `%21`
> - `?` $\rightarrow$ `%3F`
> 
> *Example:* If your password is `P@ss#w:rd!`, the encoded string is `P%40ss%23w%3Ard%21`.
> Correct URL:
> `postgresql://postgres.myproject:P%40ss%23w%3Ard%21@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require`

---

## 5. Cryptographic Key Architecture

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
  - **NEVER stored on the DigitalOcean droplet.** Even if the droplet is completely compromised, an attacker cannot read any historical or current backup archives.

---

## 6. Systemd Automated Daily Backup Timer

The backup runs daily at **01:30 Africa/Addis_Ababa** (which is permanently **22:30 UTC** of the previous day, since Ethiopia is UTC+3 year-round with zero daylight saving time).

### Installing the Timer
```bash
sudo cp scripts/backup/schoolpay-backup.service /etc/systemd/system/
sudo cp scripts/backup/schoolpay-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now schoolpay-backup.timer
```

### Verifying Timer Schedule
Confirm the exact schedule using `systemd-analyze calendar`:
```bash
systemd-analyze calendar "*-*-* 22:30:00 UTC"
# Output shows:
# Normalized form: *-*-* 22:30:00 UTC
#     Next elapse: Fri 2026-10-24 22:30:00 UTC
#        (in UTC+3: Sat 2026-10-25 01:30:00 EAT)
```
Or test with explicit timezone:
```bash
systemd-analyze calendar "*-*-* 01:30:00 Africa/Addis_Ababa"
```

Check active timer status:
```bash
systemctl list-timers schoolpay-backup.timer
```

### Healthchecks.io Dead-Man's Switch Configuration
Configure your check on [Healthchecks.io](https://healthchecks.io):
- **Check Name**: `SchoolPay Daily Database Backup`
- **Period**: `1 day` (24 hours)
- **Grace Time**: `2 hours` (allows for variable backup duration and network fluctuations)
- **Ping URL**: Assign to `HEALTHCHECK_PING_URL` in `.env.production`
- **Failure Notification**: If the script encounters an error, it pings `${HEALTHCHECK_PING_URL}/fail`. If the timer doesn't run by 03:30 EAT, Healthchecks alerts immediately via Telegram/Slack/Email.

For storage backups (`scripts/backup/backup-storage.sh`):
- **Check Name**: `SchoolPay Daily Storage Backup`
- **Period**: `1 day`
- **Grace Time**: `2 hours`
- **Ping URL**: Assign to `STORAGE_HEALTHCHECK_URL` in `.env.production`

---

## 7. Monthly Restore Drill & Verification

Testing backups is as important as creating them. SchoolPay provides `scripts/backup/restore-test.sh` to download the latest backup, decrypt it, restore it into a scratch database, and run automated integrity queries.

### Current drill requirements

For the V23 drill use a new, empty database named `schoolpay_restore_test` or `scratch_db` with the default public schema and the `schoolpay_app` role present. The runner also accepts an underscore followed by a unique alphanumeric suffix. A scheduled drill needs a newly provisioned empty target each time. It refuses to erase an existing schema. Use the same or newer client than the database and sufficient temporary space for the decrypted archive and expanded SQL. Set TMPDIR to a private encrypted scratch location. Use a disposable environment and a temporary key copy. The explicit `--i-understand-temporary-key` flag removes that copy even on failure. The `--allow-disk-key` flag alone now leaves key disposal to the operator.

The restore omits grants and owners. Apply and verify production grants separately. Leave new payments paused and background workers stopped during recovery. Reconcile every paid and pending reference, charge balance, close revision, deposit and outstanding receipt job against the pre-incident evidence and provider records. Treat uncertain delivery as requiring operator review. A passing database drill alone cannot authorize reopening.

### Option A: Run Drill on a Separate Machine or Temporary Droplet (STRONGLY PREFERRED)
The recommended approach is to run the drill completely off the production server:
1. Spin up a temporary droplet on DigitalOcean (e.g., $4/mo basic droplet destroyed after drill) or use a local development PC.
2. Mount a ramdisk on tmpfs (`/dev/shm` or `/run/user/<uid>/`) and copy the private key there.
3. Run:
   ```bash
   bash scripts/backup/restore-test.sh \
     --scratch-url "postgresql://postgres:password@localhost:5432/schoolpay_restore_test" \
     --key-file /dev/shm/schoolpay-backup-key.txt
   ```
4. Verify the report displays `[PASS]` for all table counts and foreign key checks.
5. Destroy the temporary droplet or drop the test database.

### Option B: Run Drill with Containerized Scratch Database
If testing on a staging droplet:
1. Run an isolated scratch PostgreSQL container:
   ```bash
   docker run --name restore-drill-pg -e POSTGRES_DB=schoolpay_restore_test -e POSTGRES_PASSWORD=scratch_pass -p 127.0.0.1:5433:5432 -d postgres:16-alpine
   ```
2. Once ready, run `docker exec restore-drill-pg psql -U postgres -d schoolpay_restore_test -c "CREATE ROLE schoolpay_app NOLOGIN"`. Place your temporary private key copy in `/dev/shm/temp-key.txt` (tmpfs RAM disk, never physical storage).
3. Execute the drill:
   ```bash
   bash scripts/backup/restore-test.sh \
     --scratch-url "postgresql://postgres:scratch_pass@localhost:5433/schoolpay_restore_test" \
     --key-file /dev/shm/temp-key.txt
   ```
4. Stop and remove the scratch container:
   ```bash
   docker rm -f restore-drill-pg
   ```
*(Never purge system packages or `/var/lib/postgresql` on an active droplet).*

---

## 8. Disaster Recovery Scenarios

### Scenario A: Complete Database Catastrophe (Full Restore)
To restore the full database into a fresh production or staging PostgreSQL instance:

```bash
# 1. Download latest encrypted backup from object storage
rclone copyto spaces:schoolpay-backups/daily/schoolpay_prod_YYYYMMDD_HHMMSSZ.dump.age /tmp/latest.dump.age

# 2. Decrypt archive using your offline private key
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
   bash scripts/backup/restore-test.sh \
     --scratch-url "postgresql://postgres:postgres@localhost:5432/scratch_db" \
     --key-file /path/to/key.txt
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

## 9. Supabase Storage Backup (School Logos)

School logos are stored in Supabase Storage under the bucket `school-assets` (paths `school-logos/{schoolId}/`).
A standalone backup script is provided at `scripts/backup/backup-storage.sh`.

### Manual or Scheduled Execution
```bash
chmod +x scripts/backup/backup-storage.sh
./scripts/backup/backup-storage.sh
```
It queries the Supabase Storage REST API using `SUPABASE_SERVICE_KEY`, downloads all logo files, and syncs them to off-site object storage (`${RCLONE_REMOTE}/storage/school-logos/`).

Supports dry-run testing:
```bash
./scripts/backup/backup-storage.sh --dry-run
```

---

## 10. Monthly Restore-Drill Checklist

Conduct this drill on the 1st of every month:

- [ ] **Step 1:** Download the latest monthly backup (`schoolpay_prod_...dump.age`) from object storage.
- [ ] **Step 2:** Retrieve private age key from offline password manager.
- [ ] **Step 3:** Run `restore-test.sh` against a scratch database (preferred: separate machine; or temporary scratch server on droplet).
- [ ] **Step 4:** Verify `RESTORE DRILL REPORT` displays all green `[PASS]` checks.
- [ ] **Step 5:** Verify row counts for `schools`, `students`, and `payments` match expected growth.
- [ ] **Step 6:** Verify foreign key queries report 0 orphaned records.
- [ ] **Step 7:** Document the test date and results in company operations log.
- [ ] **Step 8:** Shred all decrypted scratch dumps and lock private key back into vault.

---

## 11. Automated Weekly Restore-Test & Honest RPO/RTO

### Automated Weekly Schedule
Install the weekly restore-test systemd unit and timer (runs every Sunday at `03:00 UTC` / `06:00 EAT`):
```bash
sudo cp scripts/backup/schoolpay-restore-test.service /etc/systemd/system/
sudo cp scripts/backup/schoolpay-restore-test.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now schoolpay-restore-test.timer
```
Requires `RESTORE_SCRATCH_DB_URL` (an isolated scratch PostgreSQL instance, never production) and `RESTORE_AGE_KEY_FILE` (tmpfs `/dev/shm/...` or dedicated test key) in `/opt/schoolpay/.env.production`. On failure, `restore-test.sh` pings `${RESTORE_HEALTHCHECK_URL}/fail` and sends a Telegram/email alert via `scripts/alert-notify.sh`.

### Honest RPO & RTO Assessment
- **RPO = 24 hours** (daily `pg_dump` at `22:30 UTC` / `01:30 EAT`). Without Supabase Pro PITR ($100/mo add-on), up to 24 hours of transactions could be lost in a total DB loss.
- **RTO = ~20–45 minutes** (downloading encrypted dump from S3/B2, `age -d` decryption, `pg_restore` into fresh DB, and reconnecting app). Note: `restore-test.sh` has **not** yet been timed against a live production-sized Supabase database in this repo; the `< 45 min` target assumes pilot-scale dumps (< 1 GB).
