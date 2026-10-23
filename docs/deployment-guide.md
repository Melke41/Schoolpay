# SchoolPay Deployment Guide

## Prerequisites
- DigitalOcean account
- Domain name (schoolpay.et or similar)
- Docker Hub account
- GitHub repository with secrets configured

## Step 1 — Create DigitalOcean Droplet

1. Log in to DigitalOcean
2. Create Droplet:
   - Image: Ubuntu 22.04 LTS
   - Size: Basic — $12/month (2GB RAM, 1 CPU, 50GB SSD)
   - Region: Frankfurt (closest to Ethiopia)
   - Authentication: SSH Key (add your public key)
   - Hostname: schoolpay-prod

3. Note the droplet IP address

## Step 2 — Point Domain to Droplet

In your domain registrar:
- Add A record: schoolpay.et → [droplet IP]
- Add A record: www.schoolpay.et → [droplet IP]
- Wait 5-30 minutes for DNS propagation

## Step 3 — Setup Server

SSH into the droplet:
```bash
ssh root@[droplet-ip]
```

Run the setup script:
```bash
curl -o setup.sh https://raw.githubusercontent.com/Melke41/Schoolpay/main/scripts/setup-droplet.sh
bash setup.sh
```

## Step 4 — Deploy Application

Switch to schoolpay user:
```bash
su - schoolpay
cd /opt/schoolpay
```

Copy production files:
```bash
# Copy from your local machine:
scp docker-compose.prod.yml schoolpay@[droplet-ip]:/opt/schoolpay/
scp scripts/env.production.template schoolpay@[droplet-ip]:/opt/schoolpay/.env.production
```

Edit the environment file:
```bash
nano .env.production
# Fill in all values
```

Pull and start services:
```bash
docker-compose -f docker-compose.prod.yml \
    --env-file .env.production pull
docker-compose -f docker-compose.prod.yml \
    --env-file .env.production up -d
```

## Step 5 — Setup SSL

```bash
bash /opt/schoolpay/scripts/setup-ssl.sh
```

## Step 6 — Verify Deployment

```bash
# Check containers are running
docker ps

# Check backend health
curl https://schoolpay.et/api/health

# Check logs
docker logs schoolpay-backend --tail 50
docker logs schoolpay-frontend --tail 20
```

## Step 7 — Add GitHub Secrets

In GitHub → Settings → Secrets:
- DOCKER_USERNAME: your Docker Hub username
- DOCKER_PASSWORD: your Docker Hub token
- DO_HOST: [droplet IP]
- DO_USERNAME: schoolpay
- DO_SSH_KEY: [private SSH key]
- API_URL: https://schoolpay.et/api
- HEALTH_CHECK_URL: https://schoolpay.et/api/health

## Monitoring

View real-time logs:
```bash
docker logs -f schoolpay-backend
```

Check resource usage:
```bash
docker stats
```

Restart a service:
```bash
docker-compose -f docker-compose.prod.yml restart backend
```

## Rollback

If deployment fails, rollback to previous image:
```bash
docker pull melke41/schoolpay-backend:[previous-sha]
docker tag melke41/schoolpay-backend:[previous-sha] \
    melke41/schoolpay-backend:latest
docker-compose -f docker-compose.prod.yml up -d backend
```

---

## Frontend Deployment — Vercel

### Option A: Deploy via Vercel CLI

Install Vercel CLI:
```bash
npm install -g vercel
```

Deploy from frontend directory:
```bash
cd frontend
vercel --prod
```

Set environment variables in Vercel dashboard:
- VITE_API_BASE_URL: https://api.schoolpay.et/api
- VITE_SENTRY_DSN: (Optional) https://public_key@oXXXXXX.ingest.us.sentry.io/XXXXXXX (leave blank to disable frontend Sentry)

### Option B: Deploy via GitHub Integration

1. Go to vercel.com → New Project
2. Import GitHub repo: Melke41/Schoolpay
3. Configure:
   - Root Directory: frontend
   - Build Command: npm run build
   - Output Directory: dist
   - Node.js Version: 20
4. Add Environment Variables:
   - VITE_API_BASE_URL = https://api.schoolpay.et/api
   - VITE_SENTRY_DSN = (Optional) https://public_key@oXXXXXX.ingest.us.sentry.io/XXXXXXX
5. Deploy

### Custom Domain on Vercel

1. Vercel Dashboard → Project → Settings → Domains
2. Add domain: schoolpay.et
3. Vercel provides SSL automatically
4. Update DNS:
   - A record: @ → 76.76.21.21 (Vercel IP)
   - CNAME: www → cname.vercel-dns.com

### Vercel vs DigitalOcean Frontend

Option A (Vercel):
- FREE for personal projects
- Global CDN — fast everywhere
- Automatic SSL
- Zero config deployments
- Best for: frontend only

Option B (DigitalOcean with nginx):
- Paid ($12/month includes frontend)
- Full control
- Same server as backend
- Best for: keeping everything together

RECOMMENDATION: Use Vercel for frontend, DigitalOcean for backend. This is the modern JAMstack approach.
