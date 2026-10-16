#!/bin/bash
# Run on the DigitalOcean droplet AFTER DNS points to it
# Replace schoolpay.et with your actual domain

DOMAIN="schoolpay.et"
EMAIL="melke@schoolpay.et"

echo "Setting up SSL for $DOMAIN..."

# Stop nginx temporarily for certbot
systemctl stop nginx

# Get certificate
certbot certonly --standalone \
    -d $DOMAIN \
    -d www.$DOMAIN \
    --email $EMAIL \
    --agree-tos \
    --non-interactive

# Enable site config
cp /opt/schoolpay/nginx/schoolpay.conf \
    /etc/nginx/sites-available/schoolpay
ln -sf /etc/nginx/sites-available/schoolpay \
    /etc/nginx/sites-enabled/schoolpay
rm -f /etc/nginx/sites-enabled/default

# Test config
nginx -t

# Start nginx
systemctl start nginx

# Auto-renew SSL
(crontab -l 2>/dev/null; echo "0 12 * * * /usr/bin/certbot renew --quiet && systemctl reload nginx") | crontab -

echo "SSL setup complete!"
echo "SchoolPay is now available at https://$DOMAIN"
