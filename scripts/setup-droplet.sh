#!/bin/bash
# Run this on a fresh Ubuntu 22.04 DigitalOcean droplet
# as root: bash setup-droplet.sh

set -e

echo "Setting up SchoolPay server..."

# ── System Update ──────────────────────────────────
apt-get update -y
apt-get upgrade -y

# ── Install Docker ─────────────────────────────────
curl -fsSL https://get.docker.com | sh
systemctl enable docker
systemctl start docker

# ── Install Docker Compose ─────────────────────────
curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" \
    -o /usr/local/bin/docker-compose
chmod +x /usr/local/bin/docker-compose

# ── Create app user ────────────────────────────────
useradd -m -s /bin/bash schoolpay
usermod -aG docker schoolpay
usermod -aG sudo schoolpay

# ── Create app directory ───────────────────────────
mkdir -p /opt/schoolpay
chown schoolpay:schoolpay /opt/schoolpay

# ── Install Nginx (for SSL termination) ────────────
apt-get install -y nginx certbot python3-certbot-nginx

# ── Install fail2ban (extra brute force protection) ─
apt-get install -y fail2ban
systemctl enable fail2ban
systemctl start fail2ban

# ── Configure UFW firewall ─────────────────────────
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80
ufw allow 443
ufw --force enable

# ── Configure fail2ban for SSH ─────────────────────
cat > /etc/fail2ban/jail.local << 'EOF'
[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log
maxretry = 5
bantime = 3600
findtime = 600
EOF
systemctl restart fail2ban

# ── Set up log rotation ────────────────────────────
cat > /etc/logrotate.d/schoolpay << 'EOF'
/opt/schoolpay/logs/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0644 schoolpay schoolpay
}
EOF

# ── Create SchoolPay directory structure ───────────
su - schoolpay -c "mkdir -p /opt/schoolpay/{logs,ssl,nginx}"

echo ""
echo "Server setup complete!"
echo "Next steps:"
echo "1. Copy docker-compose.prod.yml to /opt/schoolpay/"
echo "2. Create /opt/schoolpay/.env.production"
echo "3. Set up SSL with certbot"
echo "4. Run: cd /opt/schoolpay && docker-compose up -d"
