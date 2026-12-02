# Production Deployment Guide

## Prerequisites

- Docker & Docker Compose
- Domain name with DNS pointing to your server
- S3-compatible object storage (AWS S3, Cloudflare R2, DigitalOcean Spaces, or MinIO)
- SonicPesa API credentials
- TLS certificates (Let's Encrypt / Certbot or Cloudflare Proxy)

## Steps

1. **Configure `.env`:**
   Copy `.env.example` to `.env` and set strong random 64-char secrets for `SESSION_SECRET`, `PLAYBACK_TOKEN_SECRET`, and `ADMIN_SESSION_SECRET`. Set `COOKIE_SECURE=true`, `STORAGE_DRIVER=s3`, and `PAYMENT_PROVIDER_MODE=sonicpesa`.

2. **Build and start services:**
   ```bash
   docker compose up -d --build
   ```

3. **Run database migrations & initial admin seed:**
   ```bash
   docker compose exec api pnpm --filter @ppv/database migrate
   docker compose exec api pnpm --filter @ppv/database seed
   ```

4. **Verify health:**
   ```bash
   curl -f http://localhost/api/v1/health
   ```

5. **Database Backups:**
   Schedule daily `pg_dump`:
   ```bash
   docker compose exec -T postgres pg_dump -U postgres ppv_streaming > backup_$(date +%F).sql
   ```

