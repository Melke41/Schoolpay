#!/bin/bash
# Run on DigitalOcean droplet daily
# Backs up key tables to a JSON file

set -e

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/opt/schoolpay/backups"

mkdir -p $BACKUP_DIR

echo "Starting SchoolPay database backup..."

# Get DB credentials from environment
source /opt/schoolpay/.env.production

# Use psql to export critical tables
# Install: apt-get install postgresql-client

PGPASSWORD=$DB_PASSWORD psql \
    "postgresql://$DB_USERNAME@$(echo $DB_URL | \
    grep -oP '(?<=@)[^/]+(?=/)')/postgres" \
    -c "COPY (SELECT * FROM payments) \
    TO STDOUT WITH CSV HEADER" \
    > $BACKUP_DIR/payments_$DATE.csv

PGPASSWORD=$DB_PASSWORD psql \
    "postgresql://$DB_USERNAME@$(echo $DB_URL | \
    grep -oP '(?<=@)[^/]+(?=/)')/postgres" \
    -c "COPY (SELECT * FROM schools) \
    TO STDOUT WITH CSV HEADER" \
    > $BACKUP_DIR/schools_$DATE.csv

PGPASSWORD=$DB_PASSWORD psql \
    "postgresql://$DB_USERNAME@$(echo $DB_URL | \
    grep -oP '(?<=@)[^/]+(?=/)')/postgres" \
    -c "COPY (SELECT * FROM students) \
    TO STDOUT WITH CSV HEADER" \
    > $BACKUP_DIR/students_$DATE.csv

# Compress backups
tar -czf $BACKUP_DIR/backup_$DATE.tar.gz \
    $BACKUP_DIR/*_$DATE.csv

# Remove individual CSV files
rm $BACKUP_DIR/*_$DATE.csv

# Keep only last 30 days of backups
find $BACKUP_DIR -name "backup_*.tar.gz" \
    -mtime +30 -delete

echo "Backup complete: backup_$DATE.tar.gz"
ls -lh $BACKUP_DIR/backup_$DATE.tar.gz
