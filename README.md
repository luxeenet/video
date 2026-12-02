# Anonymous Pay-Per-View Video Streaming Platform

A production-ready, lightweight Pay-Per-View (PPV) video-on-demand platform built with Next.js, Fastify, PostgreSQL (Prisma), Redis (BullMQ), FFmpeg (HLS), S3-compatible private object storage, and SonicPesa mobile money integration (TZS).

## Key Features

- **Zero-account viewing:** Visitors browse, purchase, and watch without registration, login, or subscriptions.
- **Pay-Per-View in TZS:** One purchase unlocks one video for lifetime viewing.
- **SonicPesa Mobile Money:** USSD Push checkout (M-Pesa, Tigo Pesa, Airtel Money, Halopesa) with HMAC-SHA256 webhook verification and atomic entitlement creation.
- **Protected HLS Streaming:** Original video files remain in private storage. Playback uses short-lived HMAC-signed manifest and segment tokens validated per `videoId`.
- **Anonymous Purchase Recovery:** Recover lifetime access on any device using Purchase Reference + verified payment phone number.
- **Full Admin Console:** Separate `/admin` interface with RBAC, chunked/presigned video uploads, FFmpeg HLS transcoding, static & animated thumbnail optimization, real-time revenue/view analytics, and audit logging.

## Quick Start (Local Development)

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
   Update `DATABASE_URL` with your PostgreSQL credentials, and configure `REDIS_URL`.

2. **Install dependencies:**
   ```bash
   pnpm install
   ```

3. **Generate Prisma client, push schema, and seed initial admin + categories:**
   ```bash
   pnpm db:generate
   pnpm db:push
   pnpm db:seed
   ```

4. **Run development servers (API + Worker + Web):**
   ```bash
   pnpm dev
   ```
   - Public Website: `http://localhost:3000`
   - Admin Panel: `http://localhost:3000/admin/login`
   - API Server: `http://localhost:4000/api/v1/health`

## Testing & Verification

```bash
pnpm typecheck
pnpm test
pnpm build
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Docker Compose + Nginx production deployment.

