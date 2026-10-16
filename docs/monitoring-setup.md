# SchoolPay Monitoring Setup

## Free Uptime Monitoring — UptimeRobot

1. Go to uptimerobot.com → Sign up free
2. Add Monitor:
   - Monitor Type: HTTP(s)
   - Friendly Name: SchoolPay API
   - URL: https://schoolpay.et/api/health
   - Monitoring Interval: 5 minutes
3. Add Alert Contact:
   - Alert via: Email + SMS
   - Email: your email
4. Add second monitor for frontend:
   - URL: https://schoolpay.et

Free tier gives:
- 50 monitors
- 5-minute intervals
- Email/SMS alerts
- Status page

## Alternative: BetterUptime (free tier)

1. betteruptime.com → Sign up
2. Add monitor: https://schoolpay.et/api/health
3. Set alert phone: your Ethiopian number
4. Public status page available

## What to Monitor

| Endpoint | Expected Response | Alert If |
|---|---|---|
| /api/health | 200 OK | Non-200 |
| Frontend / | 200 OK | Non-200 |
| /api/auth/login | Reachable | Timeout |

## Alert Escalation

Level 1 (5 min down): Email alert
Level 2 (15 min down): SMS alert  
Level 3 (30 min down): Call phone

## Recovery Playbook

If backend is down:
```bash
ssh schoolpay@[droplet-ip]
cd /opt/schoolpay
docker logs schoolpay-backend --tail 100
docker-compose -f docker-compose.prod.yml restart backend
```

If database is unreachable:
- Check Supabase status: status.supabase.com
- Check connection pooler URL is correct
- Verify .env.production DB credentials

If out of disk space:
```bash
df -h
docker system prune -f
find /opt/schoolpay/logs -mtime +7 -delete
```
