#!/bin/bash
# Performance health check script
# Run periodically to detect slowdowns

BASE_URL="http://localhost:8080"
LOG_FILE="/opt/schoolpay/logs/perf.log"
THRESHOLD_MS=2000

timestamp() {
    date "+%Y-%m-%d %H:%M:%S"
}

check_endpoint() {
    local endpoint=$1
    local name=$2
    
    start=$(date +%s%N)
    status=$(curl -s -o /dev/null -w "%{http_code}" \
        --max-time 10 "$BASE_URL$endpoint")
    end=$(date +%s%N)
    
    duration_ms=$(( (end - start) / 1000000 ))
    
    if [ "$status" != "200" ]; then
        echo "$(timestamp) ERROR $name: status=$status" \
            >> $LOG_FILE
    elif [ "$duration_ms" -gt "$THRESHOLD_MS" ]; then
        echo "$(timestamp) SLOW $name: ${duration_ms}ms" \
            >> $LOG_FILE
    else
        echo "$(timestamp) OK $name: ${duration_ms}ms" \
            >> $LOG_FILE
    fi
}

echo "$(timestamp) Performance check starting..." \
    >> $LOG_FILE

check_endpoint "/api/health" "Health"

# Check with auth token if available
if [ -n "$TEST_TOKEN" ]; then
    start=$(date +%s%N)
    curl -s -o /dev/null \
        -H "Authorization: Bearer $TEST_TOKEN" \
        "$BASE_URL/api/admin/dashboard/stats"
    end=$(date +%s%N)
    duration_ms=$(( (end - start) / 1000000 ))
    echo "$(timestamp) Dashboard: ${duration_ms}ms" \
        >> $LOG_FILE
fi

echo "$(timestamp) Performance check complete" \
    >> $LOG_FILE
