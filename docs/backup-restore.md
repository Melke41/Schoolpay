# SchoolPay — Database Backup & Disaster Recovery Guide

## 1. Overview & Recovery Objectives

The pilot requires **at most five minutes of data loss and recovery within 60 minutes**. Daily snapshots can lose a full day of transactions, or more after a failed run. Before launch, enable continuous WAL archiving or managed point-in-time recovery (PITR), alert on archiving lag and rehearse a timed recovery at representative volume. A passing dump drill does not establish either objective.

## 2. Independent snapshots and retention

The timer uses `scripts/backup/backup-db.sh` to dump **only the public schema** with Flyway history. Keep separate recovery procedures for global roles, grants, extensions, managed services, uploaded objects and secrets. Use an encrypted private TMPDIR for plaintext working files. Store encrypted archives in a separate failure domain. Configure independent access controls and version retention or object lock at the provider. The script alone cannot guarantee immutability.

Keep the latest seven daily objects, four Sunday copies and six first-of-month copies (UTC). Each tier is pruned only after a new object is uploaded and read back byte for byte. Extra same-day runs consume slots. Only names matching `schoolpay_prod_YYYYMMDD_HHMMSSZ.dump.age` are eligible. Investigate failed uploads, verification, listings or deletions immediately. Review the oldest recoverable point, versions, retention holds, expiration and offline key availability monthly with the data owner. Preserve keys for all retained generations. Confirm the policy against legal and privacy requirements before collecting live data.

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
  - **Keep the private key off the application and backup hosts.**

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

For the current drill use a new, empty database named `schoolpay_restore_test` or `scratch_db` with the default public schema and both `schoolpay_app` and `schoolpay_guardian` present as unprivileged NOLOGIN roles without memberships. The runner also accepts an underscore followed by a unique alphanumeric suffix. A scheduled drill needs a newly provisioned empty target each time. It refuses to erase an existing schema. Use the same or newer client than the database and sufficient temporary space for the decrypted archive and expanded SQL. Set TMPDIR to a private encrypted scratch location. Use a disposable environment and a temporary key copy. The explicit `--i-understand-temporary-key` flag removes that copy even on failure. The `--allow-disk-key` flag alone now leaves key disposal to the operator.

The restore checks guardian and journal policies, enabled journal triggers, principal mismatches and session revocation. It omits grants and owners. Apply and verify production grants separately. Leave new payments paused and background workers stopped during recovery. Reconcile every paid and pending reference, charge balance, close revision, deposit and outstanding receipt job against the pre-incident evidence and provider records. Treat uncertain delivery as requiring operator review. A passing database drill alone cannot authorize reopening.

### Local rehearsal evidence

A disposable PostgreSQL 16.7 cluster upgraded synthetic V21 records through V31 (30 migrations present). The backup script encrypted a public-schema dump with age and compared the uploaded bytes through local rclone. Pruning kept seven of nine matching daily files and preserved an unrelated file. The restore recovered ETB 100.25 in principal on a gross payment of ETB 105.25, one journal row, both journal triggers, all checked policies and zero live sessions. The same separate synthetic MFA key verified the enrolled authenticator before and after recovery. A repeat restore refused the populated database. An independently encrypted fixture missing its journal entry failed with one mismatch.

This rehearsal used two databases in one local cluster. Off-site retrieval, independent role provisioning, production volumes, provider reconciliation, weekly and monthly retention, and timed PITR remain unverified.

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
2. Once ready, run `docker exec restore-drill-pg psql -U postgres -d schoolpay_restore_test -c "CREATE ROLE schoolpay_app NOLOGIN; CREATE ROLE schoolpay_guardian NOLOGIN"`. Place your temporary private key copy in `/dev/shm/temp-key.txt` (tmpfs RAM disk, never physical storage).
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

### Recover to a new instance

1. Pause collections and stop workers. Record UTC incident time, the last known good transaction, affected schools and provider references in a restricted incident record. Preserve the original database and logs.
2. Select the latest safe point before corruption. Restore PITR to a new isolated instance, or use the verified independent archive and section 7 when PITR is unavailable. Record the actual recovered transaction boundary and the gap to the incident. A filename or latest payment timestamp alone cannot prove the recovery point.
3. Verify Flyway history against the release. Reapply reviewed ownership, grants and revocations, including function permissions. Test both allowed and denied access as school and guardian users. Revoke restored sessions, invalidate outstanding authentication challenges and test staff MFA using the independently recovered factor key.
4. Reconcile the missing interval against provider exports and school receipts. Check paid and refunded principal, journal pairs, charges, closes, pending payments and notices. Require finance and operations approval before routing traffic or restarting workers. For partial loss, compare a recovered copy and apply a reviewed school-specific repair with rollback. Avoid in-place table replacement.
5. Record elapsed time through safe reopening, measured data loss, exceptions, owners and sign-off. Escalate any objective breach. Destroy disposable resources and temporary key copies.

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

- [ ] **Step 1:** Identify the latest daily backup (`schoolpay_prod_...dump.age`) from object storage.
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
On an isolated recovery host with a dedicated environment file and a fresh empty target provisioned for each run, install the weekly restore-test systemd unit and timer (runs every Sunday at `03:00 UTC` / `06:00 EAT`):
```bash
sudo cp scripts/backup/schoolpay-restore-test.service /etc/systemd/system/
sudo cp scripts/backup/schoolpay-restore-test.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now schoolpay-restore-test.timer
```
Requires `RESTORE_SCRATCH_DB_URL` (an isolated scratch PostgreSQL instance, never production) and `RESTORE_AGE_KEY_FILE` (tmpfs `/dev/shm/...` or dedicated test key) in `/opt/schoolpay/.env.production`. On failure, `restore-test.sh` pings `${RESTORE_HEALTHCHECK_URL}/fail` and sends a Telegram/email alert via `scripts/alert-notify.sh`.

### Evidence to retain

Record the snapshot name, source and destination versions, selected recovery point, elapsed time, latest recovered marker, journal and session results, isolated access checks and reviewer. Keep identifiers and credentials out of shared reports. Test older weekly and monthly generations separately by copying a selected encrypted object into a clean temporary remote under `daily/`. Never repoint production backup jobs at the drill location.
