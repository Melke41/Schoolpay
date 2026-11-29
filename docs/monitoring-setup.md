# SchoolPay Monitoring & Alerting Setup

## 1. Free-Tier External Uptime & Error Tracking
1. **UptimeRobot (Free Tier — 50 monitors, 5-min interval):**
   - Monitor 1: `https://api.schoolpay.et/api/health` (HTTP 200, keyword `"UP"`)
   - Monitor 2: `https://schoolpay.et` (HTTP 200)
   - Alert Contact: Email + Telegram webhook
2. **Sentry (Free Tier — 5k errors/month):**
   - Backend (`SENTRY_DSN`) & Frontend (`VITE_SENTRY_DSN`) error tracking with release SHA tags.
3. **Healthchecks.io (Free Tier — 20 checks):**
   - Dead-man's-switch URLs for `backup-db.sh` (`HEALTHCHECK_PING_URL`), `backup-storage.sh` (`STORAGE_HEALTHCHECK_URL`), `restore-test.sh` (`RESTORE_HEALTHCHECK_URL`), and `check-disk-and-certs.sh` (`HEALTHCHECK_ALERT_URL`).

---

## 2. Automated Droplet Monitoring (`scripts/monitor.sh` + Telegram/Email)

### Setup Telegram Bot Alerts (Free)
1. Message `@BotFather` on Telegram → `/newbot` → copy `TELEGRAM_BOT_TOKEN`.
2. Message your bot, then fetch `chat.id` from `https://api.telegram.org/bot<TOKEN>/getUpdates`.
3. Add `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and optional `ALERT_EMAIL` to `/opt/schoolpay/.env.production`.

### What `scripts/monitor.sh` Checks Every 5 Minutes
| Check | Source | Threshold / Condition | Action |
|---|---|---|---|
| **Uptime** | `http://127.0.0.1:8080/api/health` | Non-200 or missing `"UP"` | Restart `backend`, poll `12x5s`, alert Telegram/Email |
| **Error Rate** | `docker logs --since 5m schoolpay-backend` | `>= 10` `ERROR` / `5xx` entries | Alert Telegram/Email |
| **Webhook Failures** | `docker logs --since 5m schoolpay-backend` | `>= 3` Chapa/webhook signature or processing failures | Alert Telegram/Email |
| **Stuck `PENDING` Payments** | PostgreSQL `payments` table (if `psql` + `DB_BACKUP_URL` set) | Any `PENDING` row older than `30` minutes | Alert Telegram/Email |

### Crontab Schedule on Droplet
```cron
*/5 * * * * /opt/schoolpay/scripts/monitor.sh
0 * * * * /opt/schoolpay/scripts/check-disk-and-certs.sh >> /opt/schoolpay/logs/disk-certs.log 2>&1
```

---

## 3. Recovery Playbook
- **Backend down:** `ssh schoolpay@<droplet-ip> "cd /opt/schoolpay && docker logs schoolpay-backend --tail 100"`
- **Database unreachable:** Check `status.supabase.com` and verify `DB_URL` uses Session Pooler port `5432`.
- **Disk full:** `df -h && docker image prune -f && find /opt/schoolpay/logs -mtime +7 -delete`
