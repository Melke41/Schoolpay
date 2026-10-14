#!/bin/bash
set -e

echo "Starting SchoolPay in production mode..."

docker-compose \
  -f docker-compose.prod.yml \
  --env-file .env.production \
  up -d

echo "SchoolPay is running!"
echo "Frontend: http://localhost:3000"
echo "Backend: http://localhost:8080"
