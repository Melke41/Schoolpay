$ErrorActionPreference = "Stop"

Write-Host "Starting SchoolPay in development mode..." -ForegroundColor Cyan

if (-not (Test-Path ".env.docker")) {
  Copy-Item ".env.docker.example" ".env.docker"
  Write-Host "Created .env.docker from example" -ForegroundColor Yellow
  Write-Host "Please fill in your credentials in .env.docker" -ForegroundColor Red
  exit 1
}

docker-compose --env-file .env.docker up --build
