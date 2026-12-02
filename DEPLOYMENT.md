# Production Deployment Guide — `zambizaleo.online`

> **Note:** GitHub hosts your source code and runs **GitHub Actions CI/CD** (`.github/workflows/ci.yml`), while the live application (Next.js SSR, Fastify API, PostgreSQL, Redis, and FFmpeg worker) runs on a Linux VPS / cloud server using Docker Compose.

---

## Quick One-Command Automated Setup (Recommended)

Once your DNS `A` records (`@` and `www`) point to your Ubuntu 22.04/24.04 VPS IP, SSH in as `root` and run this single command:

```bash
curl -fsSL https://raw.githubusercontent.com/luxeenet/video/main/scripts/deploy.sh | sudo bash
```

This script automatically:
1. Installs Docker, Docker Compose, Git, and Certbot.
2. Clones `https://github.com/luxeenet/video.git` into `/opt/video`.
3. Generates `.env` with strong random secrets (`POSTGRES_PASSWORD`, `SESSION_SECRET`, `PLAYBACK_TOKEN_SECRET`, `ADMIN_SESSION_SECRET`, and `SEED_ADMIN_PASSWORD`).
4. Issues a Let's Encrypt HTTPS certificate for `zambizaleo.online` and configures Nginx for HTTPS.
5. Builds and starts all containers (`postgres`, `redis`, `api`, `worker`, `web`, `nginx`).
6. Runs `prisma db push` and `seed`, then prints your Admin login credentials.

---

## Step 1: Point Your Domain DNS (`zambizaleo.online`)

In your domain registrar or Cloudflare DNS dashboard, create these DNS records pointing to your VPS public IPv4 address (`YOUR_VPS_IP`):

| Type | Name | Value | Proxy / TTL |
|---|---|---|---|
| `A` | `@` | `YOUR_VPS_IP` | DNS Only (during Certbot SSL setup) |
| `A` | `www` | `YOUR_VPS_IP` | DNS Only |

---

## Step 2: Provision & Prepare Your Ubuntu 24.04 VPS

SSH into your server and install Docker + Docker Compose + Git:

```bash
ssh root@YOUR_VPS_IP

apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
apt install -y git certbot
```

Clone the repository into `/opt/video`:

```bash
git clone https://github.com/luxeenet/video.git /opt/video
cd /opt/video
```

---

## Step 3: Configure Production Environment (`.env`)

Copy `.env.example` to `.env` and set production values:

```bash
cp .env.example .env
nano .env
```

Generate three strong 64-character hex secrets:

```bash
openssl rand -hex 32
openssl rand -hex 32
openssl rand -hex 32
```

Required `.env` values for `zambizaleo.online`:

```env
NODE_ENV=production
APP_URL=https://zambizaleo.online
API_URL=https://zambizaleo.online
NEXT_PUBLIC_API_URL=https://zambizaleo.online
COOKIE_SECURE=true

POSTGRES_PASSWORD=your_strong_postgres_password
DATABASE_URL=postgresql://postgres:your_strong_postgres_password@postgres:5432/ppv_streaming?schema=public
REDIS_URL=redis://redis:6379

SESSION_SECRET=<64-char-hex-1>
PLAYBACK_TOKEN_SECRET=<64-char-hex-2>
ADMIN_SESSION_SECRET=<64-char-hex-3>

# Initial Admin Account (change password after first login)
SEED_ADMIN_EMAIL=admin@zambizaleo.online
SEED_ADMIN_PASSWORD=YourStrongAdminPassword123!
SEED_ADMIN_NAME=Platform Administrator
```

> **Tip:** SonicPesa API keys and Cloudflare R2 credentials can be entered either in `.env` or securely inside the **Admin Dashboard -> Settings** (`/admin/settings`) after deployment.

---

## Step 4: Obtain Free HTTPS SSL Certificate (Let's Encrypt)

Stop anything on port 80 temporarily and issue a certificate for `zambizaleo.online`:

```bash
certbot certonly --standalone -d zambizaleo.online -d www.zambizaleo.online
```

Certificates will be saved at `/etc/letsencrypt/live/zambizaleo.online/`.

---

## Step 5: Enable HTTPS in Nginx & Start the Stack

Update `docker/nginx.conf` on the server (or mount `/etc/letsencrypt` in `docker-compose.yml`) to listen on `443 ssl`:

```nginx
server {
    listen 80;
    server_name zambizaleo.online www.zambizaleo.online;
    return 301 https://zambizaleo.online$request_uri;
}

server {
    listen 443 ssl http2;
    server_name zambizaleo.online www.zambizaleo.online;

    ssl_certificate /etc/letsencrypt/live/zambizaleo.online/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/zambizaleo.online/privkey.pem;

    client_max_body_size 5G;

    location /api/v1/ {
        proxy_pass http://api:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_request_buffering off;
    }

    location / {
        proxy_pass http://web:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Mount `/etc/letsencrypt:/etc/letsencrypt:ro` under the `nginx` service in `docker-compose.yml`, then build and launch:

```bash
cd /opt/video
docker compose up -d --build
```

---

## Step 6: Initialize Database & Seed Admin

```bash
docker compose exec api pnpm --filter @ppv/database push
docker compose exec api pnpm --filter @ppv/database seed
```

Verify health:

```bash
curl -f https://zambizaleo.online/api/v1/health
```

---

## Step 7: Configure Cloudflare R2 & SonicPesa in Admin Dashboard

1. Open `https://zambizaleo.online/admin/login` and sign in with your seeded admin credentials.
2. Go to **Settings** (`/admin/settings`):
   - **Cloudflare R2:** Select `Cloudflare R2`, enter your `R2 Account ID`, `Bucket Name`, `Access Key ID`, `Secret Access Key`, and optional `Public CDN URL` (for thumbnails), then click **Test Connection**.
   - **SonicPesa:** Switch Gateway Mode to `SonicPesa Live API`, enter your `X-API-KEY` and `X-API-SECRET`, and click **Save & Encrypt Settings**.
3. In your **SonicPesa Merchant Dashboard**, set your Webhook URL to:
   ```text
   https://zambizaleo.online/api/v1/webhooks/sonicpesa
   ```

---

## Step 8: Enable Automatic GitHub Actions Deployment (Optional)

In your GitHub repository (`https://github.com/luxeenet/video`):
1. Go to **Settings -> Secrets and variables -> Actions**.
2. Add **Repository Secrets**:
   - `VPS_HOST`: `YOUR_VPS_IP`
   - `VPS_USER`: `root` (or your deploy user)
   - `VPS_SSH_KEY`: Your private SSH key
3. Add **Repository Variable**:
   - `ENABLE_AUTO_DEPLOY`: `true`

Every push to `main` will automatically run `typecheck`, `test`, `build`, and deploy to `zambizaleo.online`.

---

## Database Backups

```bash
docker compose exec -T postgres pg_dump -U postgres ppv_streaming > /root/backup_$(date +%F).sql
```
