$ErrorActionPreference = "Stop"

Write-Host "Starting SchoolPay in production mode..." -ForegroundColor Cyan

docker-compose -f docker-compose.prod.yml --env-file .env.production up -d

Write-Host "SchoolPay is running!" -ForegroundColor Green
Write-Host "Frontend: http://localhost:3000" -ForegroundColor Cyan
Write-Host "Backend: http://localhost:8080" -ForegroundColor Cyan
