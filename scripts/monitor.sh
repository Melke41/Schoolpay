#!/bin/bash
# Run on the droplet to check SchoolPay health
# Add to crontab: */5 * * * * /opt/schoolpay/scripts/monitor.sh

HEALTH_URL="http://localhost:8080/api/health"
LOG_FILE="/opt/schoolpay/logs/monitor.log"
ALERT_PHONE="+251900000000"

check_health() {
    response=$(curl -s -o /dev/null -w "%{http_code}" \
        --max-time 10 $HEALTH_URL)
    echo $response
}

timestamp() {
    date "+%Y-%m-%d %H:%M:%S"
}

STATUS=$(check_health)

if [ "$STATUS" != "200" ]; then
    echo "$(timestamp) ALERT: Health check failed ($STATUS)" \
        >> $LOG_FILE
    
    # Try to restart backend
    docker-compose -f /opt/schoolpay/docker-compose.prod.yml \
        --env-file /opt/schoolpay/.env.production \
        restart backend
    
    echo "$(timestamp) Backend restarted" >> $LOG_FILE
    
    # Check again after restart
    sleep 30
    STATUS2=$(check_health)
    
    if [ "$STATUS2" != "200" ]; then
        echo "$(timestamp) CRITICAL: Backend failed after restart" \
            >> $LOG_FILE
    else
        echo "$(timestamp) Backend recovered after restart" \
            >> $LOG_FILE
    fi
else
    echo "$(timestamp) OK: Health check passed" >> $LOG_FILE
fi
