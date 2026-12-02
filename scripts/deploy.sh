#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Automated Production Setup & Deployment Script
# Target: Ubuntu 22.04 / 24.04 VPS
# Repo:   https://github.com/luxeenet/video.git
# ==============================================================================

REPO_URL="${REPO_URL:-https://github.com/luxeenet/video.git}"
APP_DIR="${APP_DIR:-/opt/video}"
DOMAIN="${DOMAIN:-zambizaleo.online}"
BRAND_NAME="${BRAND_NAME:-KinoStream}"
SUPPORT_EMAIL="${SUPPORT_EMAIL:-support@${DOMAIN}}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@${DOMAIN}}"
ADMIN_NAME="${ADMIN_NAME:-Platform Administrator}"

echo "============================================================"
echo "  Pay-Per-View Streaming Platform — Automated Deployment"
echo "  Domain: ${DOMAIN}"
echo "  Target: ${APP_DIR}"
echo "============================================================"

if [ "$(id -u)" -ne 0 ]; then
  echo "ERROR: Please run as root (e.g. sudo bash deploy.sh)."
  exit 1
fi

# 1. Install system prerequisites (Docker, Git, Certbot, OpenSSL, Curl)
echo "[1/7] Installing system prerequisites..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git openssl ca-certificates certbot

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

# 2. Clone or update repository
echo "[2/7] Syncing repository in ${APP_DIR}..."
if [ -d "${APP_DIR}/.git" ]; then
  if [ -n "$(git -C "${APP_DIR}" status --porcelain)" ]; then
    echo "Stashing local tracked modifications before pulling..."
    git -C "${APP_DIR}" stash push -m "pre-deploy-autostash" >/dev/null
  fi
  git -C "${APP_DIR}" fetch origin main
  git -C "${APP_DIR}" pull --ff-only origin main
else
  git clone -b main "${REPO_URL}" "${APP_DIR}"
fi
cd "${APP_DIR}"

# 3. Generate .env if not already present (never overwrite existing .env)
echo "[3/7] Configuring .env..."
if [ -f "${APP_DIR}/.env" ]; then
  echo "Existing .env found — preserving current configuration."
else
  PG_PASS="$(openssl rand -hex 24)"
  SESSION_SEC="$(openssl rand -hex 32)"
  PLAYBACK_SEC="$(openssl rand -hex 32)"
  ADMIN_SEC="$(openssl rand -hex 32)"
  ADMIN_PASS="${ADMIN_PASSWORD:-$(openssl rand -base64 14 | tr -dc 'A-Za-z0-9' | head -c 16)!Aa1}"

  cat > "${APP_DIR}/.env" <<EOF
NODE_ENV=production
APP_URL=https://${DOMAIN}
API_URL=https://${DOMAIN}
NEXT_PUBLIC_API_URL=https://${DOMAIN}
NEXT_PUBLIC_BRAND_NAME=${BRAND_NAME}
NEXT_PUBLIC_BRAND_TAGLINE=Independent Cinema & Documentaries on Demand
NEXT_PUBLIC_SUPPORT_EMAIL=${SUPPORT_EMAIL}

PORT=4000
HOST=0.0.0.0
WEB_PORT=3000

POSTGRES_PASSWORD=${PG_PASS}
DATABASE_URL=postgresql://postgres:${PG_PASS}@postgres:5432/ppv_streaming?schema=public
REDIS_URL=redis://redis:6379

SESSION_SECRET=${SESSION_SEC}
PLAYBACK_TOKEN_SECRET=${PLAYBACK_SEC}
ADMIN_SESSION_SECRET=${ADMIN_SEC}
COOKIE_SECURE=true

STORAGE_DRIVER=local
LOCAL_STORAGE_PATH=./storage
R2_ACCOUNT_ID=
S3_ENDPOINT=
S3_REGION=auto
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_PUBLIC_CDN_URL=
S3_FORCE_PATH_STYLE=true

FFMPEG_PATH=/usr/bin/ffmpeg
FFPROBE_PATH=
MAX_UPLOAD_SIZE_BYTES=5368709120
STREAM_WATERMARK_TEXT=

PAYMENT_PROVIDER_MODE=mock
SONICPESA_BASE_URL=https://api.sonicpesa.com/api/v1
SONICPESA_API_KEY=
SONICPESA_API_SECRET=
SONICPESA_WEBHOOK_SECRET=

SEED_ADMIN_EMAIL=${ADMIN_EMAIL}
SEED_ADMIN_PASSWORD=${ADMIN_PASS}
SEED_ADMIN_NAME=${ADMIN_NAME}
EOF
  chmod 600 "${APP_DIR}/.env"
  echo "Generated new .env with strong random secrets."
fi

# 4. Obtain Let's Encrypt SSL certificate (if DNS resolves to this server)
echo "[4/7] Checking SSL certificate for ${DOMAIN}..."
CERT_DIR="/etc/letsencrypt/live/${DOMAIN}"
if [ ! -f "${CERT_DIR}/fullchain.pem" ]; then
  docker compose down --remove-orphans >/dev/null 2>&1 || true
  if certbot certonly --standalone --non-interactive --agree-tos --register-unsafely-without-email -d "${DOMAIN}" -d "www.${DOMAIN}"; then
    echo "SSL certificate issued for ${DOMAIN}."
  else
    echo "WARN: Certbot could not issue SSL yet (verify DNS A record points to this server). Falling back to HTTP on port 80."
  fi
fi

# 5. Configure Nginx (HTTPS if cert exists, HTTP otherwise)
echo "[5/7] Configuring Nginx..."
mkdir -p /etc/letsencrypt
if [ -f "${CERT_DIR}/fullchain.pem" ]; then
  cat > "${APP_DIR}/docker/nginx.conf" <<EOF
server {
    listen 80;
    server_name ${DOMAIN} www.${DOMAIN};
    return 301 https://${DOMAIN}\$request_uri;
}

server {
    listen 443 ssl http2;
    server_name ${DOMAIN} www.${DOMAIN};

    ssl_certificate /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;

    client_max_body_size 5G;

    location /api/v1/ {
        proxy_pass http://api:4000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_request_buffering off;
    }

    location / {
        proxy_pass http://web:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
else
  sed -i 's/COOKIE_SECURE=true/COOKIE_SECURE=false/' "${APP_DIR}/.env"
fi

# 6. Build and start Docker Compose stack
echo "[6/7] Building and starting Docker containers..."
docker compose up -d --build

echo "Waiting for API & PostgreSQL..."
sleep 10

# 7. Push Prisma schema and seed initial admin + categories
echo "[7/7] Pushing database schema and seeding initial admin..."
docker compose exec -T api pnpm --filter @ppv/database push
docker compose exec -T api pnpm --filter @ppv/database seed

echo ""
echo "============================================================"
echo "  Deployment Complete!"
echo "============================================================"
if [ -f "${CERT_DIR}/fullchain.pem" ]; then
  echo "  Public Site:   https://${DOMAIN}"
  echo "  Admin Login:   https://${DOMAIN}/admin/login"
  echo "  Webhook URL:   https://${DOMAIN}/api/v1/webhooks/sonicpesa"
else
  echo "  Public Site:   http://${DOMAIN} (HTTP fallback)"
  echo "  Admin Login:   http://${DOMAIN}/admin/login"
  echo "  Webhook URL:   http://${DOMAIN}/api/v1/webhooks/sonicpesa"
fi
echo ""
echo "  Seeded Admin Credentials (from ${APP_DIR}/.env):"
grep -E '^SEED_ADMIN_(EMAIL|PASSWORD)=' "${APP_DIR}/.env" || true
echo ""
echo "  Next: Sign in to /admin/settings to configure Cloudflare R2"
echo "  and SonicPesa live credentials."
echo "============================================================"

