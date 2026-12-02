# PROJECT_MASTER.md — Authoritative Project Specification

> **Status:** Active Development  
> **Last Updated:** 2026-12-02  
> **Project:** Anonymous Pay-Per-View Video Streaming Platform (Configurable Brand: `KinoStream` / `NEXT_PUBLIC_BRAND_NAME`)  
> **Currency:** Tanzanian Shillings (`TZS`, integer minor/whole units — no decimals)  
> **Payment Provider:** SonicPesa (Mobile Money USSD Push: M-Pesa, Tigo Pesa, Airtel Money, Halopesa)

---

## 1. Product Vision & Core Principles

A professional, lightweight, commercial-grade **Pay-Per-View (PPV)** video-on-demand platform.

- **No mandatory accounts:** Viewers never register, log in, or subscribe.
- **Per-video purchasing:** One purchase unlocks exactly one video for lifetime viewing (unless legitimately refunded or revoked).
- **Anonymous sessions & private access:** Purchases are tied to an anonymous session cookie (`HttpOnly`, `Secure`, `SameSite=Lax`) and a cryptographically secure recovery/access token (stored as SHA-256 hash in DB).
- **Protected streaming:** Original video files remain in private object storage. Playback uses HLS (`.m3u8` + `.ts` segments) authorized via short-lived HMAC-signed playback tokens validated per-manifest and per-segment against the exact requested `videoId`. No download buttons, no direct-download endpoints, no public original URLs.
- **Configurable branding:** Brand name, tagline, support contact, and accent theme are driven by environment variables and `PlatformSettings` in PostgreSQL.

---

## 2. Monorepo Architecture

```text
c:\Users\video\
├── apps/
│   ├── web/                    # Next.js (App Router, TypeScript, Tailwind CSS)
│   ├── api/                    # Fastify REST API (/api/v1, TypeScript)
│   └── worker/                 # BullMQ background worker (FFmpeg, thumbnails)
├── packages/
│   ├── database/               # Prisma schema, migrations, client, seed
│   ├── shared/                 # Zod schemas, DTOs, TZS/phone helpers, constants
│   ├── storage/                # StorageProvider interface (S3 / Local FS)
│   ├── video-processing/       # FFmpeg HLS transcoding & thumbnail optimizer
│   └── payment-providers/      # PaymentProvider interface & SonicPesa adapter
├── docs/
│   └── PROGRESS.md             # Milestone & feature tracking
├── docker/                     # Dockerfiles & Nginx config
├── PROJECT_MASTER.md           # This file (Authoritative Spec)
├── README.md
├── ARCHITECTURE.md
├── DATABASE.md
├── API_DOCUMENTATION.md
├── SECURITY.md
├── PAYMENT_INTEGRATION.md
├── VIDEO_PIPELINE.md
├── DEPLOYMENT.md
├── TESTING.md
├── CHANGELOG.md
└── .env.example
```

---

## 3. Technology Stack & Decisions

| Layer | Technology | Rationale |
|---|---|---|
| Package Manager | `pnpm` workspaces | Fast, strict dependency isolation across monorepo |
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS | SSR for SEO/OpenGraph on `/watch/[slug]`, fast mobile performance |
| Backend API | Fastify 5, TypeScript, Zod | High throughput, low overhead, schema validation |
| Database | PostgreSQL 16 + Prisma ORM | ACID transactions for payment settlement & entitlement creation |
| Queue / Cache | Redis + BullMQ | Reliable background FFmpeg processing & rate limiting |
| Video Processing | FFmpeg (`ffmpeg-static` / system `ffmpeg`) + `hls.js` | Multi-bitrate HLS (360p, 480p, 720p, 1080p) & thumbnail optimization |
| Object Storage | S3-compatible (`@aws-sdk/client-s3`) + Local FS adapter | Private originals, public/CDN thumbnails, authorized HLS delivery |
| Payments | SonicPesa REST API v1 (`SonicPesaAdapter`) | Native Tanzanian mobile money USSD push + webhook verification |
| Deployment | Docker, Docker Compose, Nginx | Reproducible production stack with HTTPS termination |

---

## 4. Database Schema Overview (PostgreSQL + Prisma)

Models:
1. `Admin` — `id`, `email`, `passwordHash`, `name`, `role` (`SUPER_ADMIN` | `ADMIN` | `EDITOR`), `isActive`, `lastLoginAt`, `createdAt`, `updatedAt`
2. `AdminSession` — `id`, `adminId`, `tokenHash`, `ipAddress`, `userAgent`, `expiresAt`, `createdAt`
3. `Category` — `id`, `name`, `slug`, `description`, `sortOrder`, `createdAt`, `updatedAt`
4. `Video` — `id`, `title`, `slug`, `description`, `categoryId`, `tags` (String[]), `accessType` (`FREE` | `PAID`), `priceTzs` (Int), `currency` (`TZS`), `status` (`DRAFT` | `PROCESSING` | `READY` | `PUBLISHED` | `UNPUBLISHED` | `FAILED`), `isFeatured`, `durationSeconds`, `staticThumbnailKey`, `animatedThumbnailKey`, `previewClipKey`, `viewCount`, `publishedAt`, `createdAt`, `updatedAt`
5. `VideoRelation` — `sourceVideoId`, `relatedVideoId`, `sortOrder` (Admin-curated related videos)
6. `VideoAsset` — `id`, `videoId`, `type` (`ORIGINAL` | `HLS_MASTER` | `THUMBNAIL_STATIC` | `THUMBNAIL_ANIMATED` | `PREVIEW_CLIP`), `storageKey`, `mimeType`, `sizeBytes`, `isPrivate`, `createdAt`
7. `VideoVariant` — `id`, `videoId`, `resolution` (`360p` | `480p` | `720p` | `1080p`), `width`, `height`, `bitrateKbps`, `playlistKey`, `status`, `createdAt`
8. `AnonymousSession` — `id`, `sessionTokenHash`, `userAgentHash`, `createdAt`, `lastSeenAt`
9. `Purchase` — `id`, `reference` (unique e.g. `PPV-...`), `videoId`, `anonymousSessionId`, `amountTzs` (Int, snapshot at purchase time), `currency` (`TZS`), `status` (`INITIATED` | `PENDING` | `PAID` | `FAILED` | `CANCELLED` | `EXPIRED` | `REFUNDED`), `buyerName`, `buyerEmail`, `buyerPhone`, `providerName` (`sonicpesa`), `providerOrderId`, `paidAt`, `createdAt`, `updatedAt`
10. `PaymentTransaction` — `id`, `purchaseId`, `provider`, `providerOrderId`, `providerTransId`, `amountTzs`, `currency`, `status`, `rawRequest`, `rawResponse`, `createdAt`, `updatedAt`
11. `PaymentWebhook` — `id`, `provider`, `event`, `providerOrderId`, `signature`, `signatureValid`, `payload`, `processed`, `processingError`, `receivedAt`
12. `ViewingEntitlement` — `id`, `purchaseId` (unique — max 1 entitlement per purchase), `videoId`, `anonymousSessionId`, `accessTokenHash` (unique SHA-256), `status` (`ACTIVE` | `REVOKED`), `revokedReason`, `createdAt`, `revokedAt`
13. `VideoView` — `id`, `videoId`, `anonymousSessionId`, `ipHash`, `createdAt`
14. `AdminAuditLog` — `id`, `adminId`, `action`, `entityType`, `entityId`, `metadata`, `ipAddress`, `createdAt`
15. `PlatformSetting` — `key` (PK), `value` (JSON/String), `updatedAt`

---

## 5. API Contract (`/api/v1`)

### Public Routes
- `GET /api/v1/health` — DB, Redis, Storage health check
- `GET /api/v1/settings/public` — Configurable brand name, tagline, support info
- `GET /api/v1/videos` — Paginated published videos (`featured`, `recent`, `popular`, `recommended`, `category`, `sort`, `page`, `limit`)
- `GET /api/v1/videos/search` — Search published videos (`q`, `category`, `accessType`, `page`, `limit`)
- `GET /api/v1/videos/:slug` — Single published video detail + entitlement status for current session
- `GET /api/v1/videos/:id/related` — Related videos (admin-selected + category/tag fallback)
- `GET /api/v1/categories` — All categories with published video counts
- `POST /api/v1/videos/:id/view` — Record video view (rate-limited)
- `POST /api/v1/purchases` — Create pending purchase for a paid video using authoritative DB price
- `GET /api/v1/purchases/:reference` — Purchase status & entitlement check (scoped to session or verified token)
- `POST /api/v1/payments/sonicpesa/initiate` — Initiate SonicPesa USSD Push for a purchase
- `POST /api/v1/webhooks/sonicpesa` — SonicPesa webhook receiver (HMAC SHA-256 verified, idempotent, transactional settlement)
- `GET /api/v1/payments/:reference/status` — Poll/verify payment status (reconciles with SonicPesa if pending)
- `POST /api/v1/playback/authorize` — Verify free video OR valid entitlement (cookie/access token) -> return short-lived signed playback token + HLS manifest URL
- `GET /api/v1/stream/:videoId/*` — Protected HLS manifest & segment proxy/signer (validates short-lived playback token against exact `videoId`, rewrites `.m3u8` segment URLs with token)
- `GET /api/v1/assets/public/:key(*)` — Public thumbnails & preview clips (when using local storage; CDN in prod)
- `POST /api/v1/access/recover` — Recover anonymous purchase via `reference` + `buyerPhone` (last 4 or full verified match, generic error to prevent enumeration)
- `GET /api/v1/access/token/:token` — Validate private access token and bind/return viewing entitlement

### Admin Routes (Protected by Admin Session Cookie + RBAC)
- `POST /api/v1/admin/auth/login`
- `POST /api/v1/admin/auth/logout`
- `GET /api/v1/admin/auth/me`
- `GET /api/v1/admin/dashboard`
- `GET /api/v1/admin/videos`
- `POST /api/v1/admin/videos`
- `GET /api/v1/admin/videos/:id`
- `PATCH /api/v1/admin/videos/:id`
- `DELETE /api/v1/admin/videos/:id`
- `POST /api/v1/admin/uploads/initiate` — Create upload session (presigned S3 URL or local chunked upload)
- `PUT /api/v1/admin/uploads/:uploadId/chunk` — Chunked upload receiver (for local storage / direct proxy)
- `POST /api/v1/admin/uploads/:uploadId/complete` — Finalize upload & enqueue BullMQ FFmpeg job
- `POST /api/v1/admin/videos/:id/thumbnails` — Upload & optimize static/animated thumbnails or preview clip
- `GET /api/v1/admin/categories`
- `POST /api/v1/admin/categories`
- `PATCH /api/v1/admin/categories/:id`
- `DELETE /api/v1/admin/categories/:id`
- `GET /api/v1/admin/transactions`
- `GET /api/v1/admin/purchases`
- `POST /api/v1/admin/purchases/:id/revoke`
- `GET /api/v1/admin/analytics`
- `GET /api/v1/admin/settings`
- `PATCH /api/v1/admin/settings`
- `GET /api/v1/admin/admin-users`
- `POST /api/v1/admin/admin-users`
- `PATCH /api/v1/admin/admin-users/:id`
- `GET /api/v1/admin/audit-logs`

---

## 6. SonicPesa Integration Contract (Verified)

Based on SonicPesa official API documentation:
- **Base URL:** `https://api.sonicpesa.com/api/v1`
- **Auth Header:** `X-API-KEY: <SONICPESA_API_KEY>`
- **Create Order:** `POST /payment/create_order`
  - Request: `{ buyer_name, buyer_email, buyer_phone ("255XXXXXXXXX"), amount (int TZS), currency ("TZS") }`
  - Response: `{ status: "success", message, data: { order_id, amount, currency, status: "PENDING", msisdn } }`
- **Check Order Status:** `POST /payment/order_status`
  - Request: `{ order_id }`
  - Statuses: `SUCCESS`, `PENDING`, `CANCELLED`, `REJECTED`
- **Webhooks:**
  - Header: `X-Sonicpesa-Signature` (HMAC SHA-256 of raw request body using `SONICPESA_API_SECRET`)
  - Payload: `{ event, order_id, amount, currency, status, transid, timestamp }`

---

## 7. Security Rules & Boundaries

- Admin passwords hashed with `bcryptjs` / `argon2` (using Node `crypto.scrypt` or `bcryptjs`).
- Admin registration is NEVER public; only `SUPER_ADMIN` can create admins, or CLI seed creates the initial admin.
- No floating-point money; all prices and amounts are integer TZS.
- Browser can NEVER mark a purchase `PAID`.
- Webhook signature verified with `crypto.timingSafeEqual` on HMAC-SHA256 of raw body.
- Payment settlement + entitlement creation occur inside a single `prisma.$transaction`.
- Playback tokens are short-lived (e.g. 5 minutes) HMAC-SHA256 tokens bound to `videoId` and `sessionId`/`entitlementId`.
- Original video files are stored under `originals/...` and NEVER served publicly.

---

## 8. Implementation Status Tracker

| Milestone | Status | Notes |
|---|---|---|
| M1: Foundation, Monorepo, DB, API, Design System | Completed | `pnpm` monorepo, Prisma schema, Fastify API, Next.js 15 design system |
| M2: Admin Auth & Video Management | Completed | `scrypt` auth, RBAC, video CRUD, categories, audit logs |
| M3: Storage, Upload Pipeline, FFmpeg & HLS | Completed | S3 & Local FS adapters, chunked/presigned upload, BullMQ + FFmpeg HLS |
| M4: Public Website, Search, Categories, Sharing | Completed | All public routes, SSR Open Graph, canonical URLs, sitemap, sharing |
| M5: SonicPesa Integration & Anonymous Purchases | Completed (Awaiting Live Credentials) | `SonicPesaAdapter` implemented & unit-tested against API v1 contract; `MockPaymentAdapter` verified end-to-end |
| M6: Viewing Entitlements & Protected Player | Completed | Atomic entitlement creation, 5-min HMAC playback tokens, `hls.js` player, recovery |
| M7: Admin Analytics, Transactions & Reporting | Completed | Real DB-driven dashboard, 14-day analytics, purchases, transactions, revocation |
| M8: Security Hardening, Tests & Performance | Completed | 16 automated Vitest tests passing, Helmet, rate limiting, `timingSafeEqual` |
| M9: Docker, Deployment & Production Verification | Prepared (Awaiting Docker/Prod Env) | Production Dockerfiles, `docker-compose.yml`, Nginx config, `.env.example`, docs |

---

## 9. Known Bugs & Resolutions

_None recorded yet._

