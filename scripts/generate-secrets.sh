#!/bin/bash
# Generates secure random values for production secrets
# Run locally — never run on production server

echo "Generating SchoolPay production secrets..."
echo ""
echo "# Copy these to your .env.production file"
echo ""
echo "JWT_SECRET=$(openssl rand -base64 64 | tr -d '\n')"
echo "STAFF_MFA_KEY=$(openssl rand -base64 32)"
echo ""
echo "# Database password — use your Supabase password"
echo "DB_PASSWORD=<your-supabase-password>"
echo ""
echo "# These are strong random values:"
echo "# Store them in a password manager"
