#!/bin/bash
set -e

echo "Starting SchoolPay in development mode..."

# Copy env file if not exists
if [ ! -f .env.docker ]; then
  cp .env.docker.example .env.docker
  echo "Created .env.docker from example"
  echo "Please fill in your credentials"
  exit 1
fi

docker-compose \
  --env-file .env.docker \
  up --build
