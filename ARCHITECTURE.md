# System Architecture

## Overview

The platform is organized as a `pnpm` monorepo with strict separation between the public/admin frontend, REST API, background video processing worker, and shared domain packages.

```text
Browser / Mobile
   │
   ├──► Nginx (HTTPS, Reverse Proxy, 5GB upload streaming)
   │      ├──► Next.js 15 (apps/web :3000) — SSR pages, SEO/OG, HLS.js player, Admin UI
   │      └──► Fastify 5 (apps/api :4000) — /api/v1 REST, Auth, SonicPesa, HLS Token Proxy
   │
   ├──► PostgreSQL 16 (Prisma ORM) — Videos, Purchases, Entitlements, Audit Logs
   ├──► Redis 7 (BullMQ) — Video transcoding queue
   └──► Worker (apps/worker) — FFmpeg multi-bitrate HLS + thumbnail optimization
          └──► StorageProvider (@ppv/storage) — S3-compatible or Local FS
```

## Key Architectural Decisions

1. **Monorepo without Microservices Overhead:** `apps/web`, `apps/api`, and `apps/worker` share `@ppv/shared` (Zod schemas, TZS/phone helpers) and `@ppv/database` (Prisma).
2. **Same-Origin Cookie Security:** Next.js proxies `/api/v1/*` to `apps/api`, allowing `HttpOnly; SameSite=Lax` cookies (`ppv_anon_sid` and `ppv_admin_sid`) to work cleanly across SSR and client fetches.
3. **Private Originals & Signed HLS Delivery:** Original uploads live under `originals/{videoId}/` and are never exposed via any public URL. HLS manifests and `.ts` segments live under `hls/{videoId}/` and are served only when a short-lived HMAC-SHA256 token matches the requested `videoId`.
4. **Provider-Agnostic Payment & Storage Adapters:** `@ppv/payment-providers` and `@ppv/storage` isolate external provider contracts behind clean TypeScript interfaces.

