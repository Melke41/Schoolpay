$ErrorActionPreference = "Stop"

Write-Host "Building SchoolPay Docker images..." -ForegroundColor Cyan

Write-Host "Building backend..." -ForegroundColor Yellow
docker build -t schoolpay-backend:latest ./backend
Write-Host "Backend built ✓" -ForegroundColor Green

Write-Host "Building frontend..." -ForegroundColor Yellow
docker build `
  --build-arg VITE_API_BASE_URL=https://schoolpay.et/api `
  -t schoolpay-frontend:latest ./frontend
Write-Host "Frontend built ✓" -ForegroundColor Green

Write-Host "All images built successfully!" -ForegroundColor Green
docker images | Select-String "schoolpay"
