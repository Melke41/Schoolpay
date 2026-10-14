#!/bin/bash
set -e

echo "Building SchoolPay Docker images..."

echo "Building backend..."
docker build -t schoolpay-backend:latest ./backend
echo "Backend built ✓"

echo "Building frontend..."
docker build \
  --build-arg VITE_API_BASE_URL=https://schoolpay.et/api \
  -t schoolpay-frontend:latest ./frontend
echo "Frontend built ✓"

echo "All images built successfully!"
docker images | grep schoolpay
