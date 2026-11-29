#!/usr/bin/env bash
# ==============================================================================
# SchoolPay TLS / Nginx + Certbot Automation Script
# Run on the DigitalOcean droplet AFTER DNS A-records for schoolpay.et,
# www.schoolpay.et, and api.schoolpay.et point to the droplet IP.
# ==============================================================================

set -euo pipefail

DOMAIN="${DOMAIN:-schoolpay.et}"
API_DOMAIN="${API_DOMAIN:-api.${DOMAIN}}"
EMAIL="${CERTBOT_EMAIL:-melke@schoolpay.et}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NGINX_CONF_SRC="${NGINX_CONF_SRC:-${SCRIPT_DIR}/nginx/schoolpay.conf}"

echo "Setting up TLS for ${DOMAIN}, www.${DOMAIN}, and ${API_DOMAIN}..."

mkdir -p /var/www/certbot

# Stop nginx temporarily for initial standalone issuance if cert doesn't exist yet
if [[ ! -d "/etc/letsencrypt/live/${DOMAIN}" ]]; then
    systemctl stop nginx || true
    certbot certonly --standalone \
        -d "${DOMAIN}" \
        -d "www.${DOMAIN}" \
        -d "${API_DOMAIN}" \
        --email "${EMAIL}" \
        --agree-tos \
        --non-interactive
else
    echo "Existing certificate found for ${DOMAIN}; expanding/renewing if needed..."
    certbot certonly --webroot -w /var/www/certbot \
        -d "${DOMAIN}" \
        -d "www.${DOMAIN}" \
        -d "${API_DOMAIN}" \
        --email "${EMAIL}" \
        --agree-tos \
        --non-interactive \
        --expand
fi

if [[ ! -f "$NGINX_CONF_SRC" ]]; then
    echo "ERROR: Nginx config template not found at $NGINX_CONF_SRC" >&2
    exit 1
fi

cp "$NGINX_CONF_SRC" /etc/nginx/sites-available/schoolpay
ln -sf /etc/nginx/sites-available/schoolpay /etc/nginx/sites-enabled/schoolpay
rm -f /etc/nginx/sites-enabled/default

nginx -t
systemctl enable nginx
systemctl restart nginx

# Idempotent auto-renewal cron (runs twice daily per Certbot recommendation)
CRON_JOB="0 0,12 * * * /usr/bin/certbot renew --quiet --deploy-hook 'systemctl reload nginx'"
if ! (crontab -l 2>/dev/null || true) | grep -Fq "/usr/bin/certbot renew"; then
    (crontab -l 2>/dev/null || true; echo "$CRON_JOB") | crontab -
fi

# Verify renewal path works
certbot renew --dry-run

echo "TLS setup complete for https://${DOMAIN} and https://${API_DOMAIN}"
