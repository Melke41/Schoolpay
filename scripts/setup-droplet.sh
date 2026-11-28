#!/usr/bin/env bash
# ==============================================================================
# SchoolPay Droplet Provisioning & Hardening Script
# Target OS: Ubuntu 22.04 LTS (DigitalOcean Droplet)
# Run as root: bash setup-droplet.sh
# ==============================================================================

set -euo pipefail

echo "Setting up and hardening SchoolPay server..."

# ── System Update & Unattended Security Upgrades ───────
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get upgrade -y
apt-get install -y unattended-upgrades apt-listchanges curl ca-certificates gnupg lsb-release

cat > /etc/apt/apt.conf.d/20auto-upgrades << 'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Download-Upgradeable-Packages "1";
APT::Periodic::AutocleanInterval "7";
APT::Periodic::Unattended-Upgrade "1";
EOF
systemctl enable unattended-upgrades
systemctl restart unattended-upgrades

# ── Install Docker & Compose Plugin ────────────────────
if ! command -v docker >/dev/null 2>&1; then
    curl -fsSL https://get.docker.com | sh
fi
apt-get install -y docker-compose-plugin || true
systemctl enable docker
systemctl start docker

# Backward-compatible docker-compose v2 standalone if not present
if ! command -v docker-compose >/dev/null 2>&1; then
    curl -fsSL "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" \
        -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
fi

# ── Create non-root app user ───────────────────────────
if ! id -u schoolpay >/dev/null 2>&1; then
    useradd -m -s /bin/bash schoolpay
fi
usermod -aG docker schoolpay

# ── Create app directory ───────────────────────────────
mkdir -p /opt/schoolpay/{logs,ssl,nginx,scripts,scripts/backup}
chown -R schoolpay:schoolpay /opt/schoolpay

# ── Install Nginx & Certbot (TLS termination) ──────────
apt-get install -y nginx certbot python3-certbot-nginx

# ── Harden SSH (SSH keys only, no password auth) ───────
mkdir -p /etc/ssh/sshd_config.d
cat > /etc/ssh/sshd_config.d/99-schoolpay-hardening.conf << 'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PubkeyAuthentication yes
PermitRootLogin prohibit-password
X11Forwarding no
MaxAuthTries 4
EOF
sshd -t
systemctl reload ssh || systemctl reload sshd

# ── Configure UFW firewall ─────────────────────────────
apt-get install -y ufw
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# ── Configure fail2ban for SSH ─────────────────────────
apt-get install -y fail2ban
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
systemctl enable fail2ban
systemctl restart fail2ban

# ── Set up log rotation ────────────────────────────────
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

echo ""
echo "Server setup & hardening complete!"
echo "Next steps:"
echo "1. Copy docker-compose.prod.yml, scripts/, and .env.production to /opt/schoolpay/"
echo "2. Run: bash /opt/schoolpay/scripts/setup-ssl.sh"
echo "3. Enable backup & restore-test timers:"
echo "   cp /opt/schoolpay/scripts/backup/schoolpay-*.{service,timer} /etc/systemd/system/"
echo "   systemctl daemon-reload && systemctl enable --now schoolpay-backup.timer schoolpay-restore-test.timer"
echo "4. Add monitoring cron:"
echo "   */5 * * * * /opt/schoolpay/scripts/monitor.sh"
echo "   0 * * * * /opt/schoolpay/scripts/check-disk-and-certs.sh"
