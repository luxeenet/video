# Changelog

## [1.0.0] — 2026-12-02

### Added
- Complete `pnpm` monorepo (`apps/web`, `apps/api`, `apps/worker`, `packages/shared`, `packages/database`, `packages/storage`, `packages/video-processing`, `packages/payment-providers`).
- PostgreSQL + Prisma normalized schema with 15 models and ACID payment settlement.
- SonicPesa REST API v1 adapter + HMAC-SHA256 webhook verification + dev mock adapter.
- FFmpeg adaptive HLS transcoding worker (360p, 480p, 720p, 1080p) and thumbnail optimization.
- Protected HLS manifest & segment delivery with short-lived `videoId`-bound HMAC tokens.
- Next.js 15 light-theme public storefront, HLS.js player, social sharing, SEO metadata/sitemap, anonymous purchase recovery, and full `/admin` console.
- Production Dockerfiles, `docker-compose.yml`, Nginx config, and comprehensive documentation.

