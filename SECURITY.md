# Security Architecture

## Authentication & Sessions

- **Admin Passwords:** Hashed using Node.js `crypto.scryptSync` with 16-byte random salt and verified with `crypto.timingSafeEqual`.
- **Admin Registration:** No public admin registration endpoint exists. Initial admin is created via CLI seed (`pnpm db:seed`); additional admins are created only by `SUPER_ADMIN`.
- **Session Cookies:** Both `ppv_anon_sid` and `ppv_admin_sid` are `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Raw tokens are never stored in the database — only SHA-256 hashes.

## Payment & Entitlement Security

- **Authoritative Pricing:** `POST /api/v1/purchases` reads `video.priceTzs` directly from PostgreSQL; client-supplied amounts are ignored.
- **No Browser Settlement:** The browser can never mark a purchase `PAID`. Settlement occurs only via verified SonicPesa webhook or server-side SonicPesa `order_status` reconciliation.
- **Webhook Verification:** `POST /api/v1/webhooks/sonicpesa` verifies `X-Sonicpesa-Signature` (HMAC-SHA256 over raw request bytes) using `timingSafeEqual`, validates exact `amountTzs` and `currency`, and settles inside a `prisma.$transaction`.

## Protected Streaming & Download Restrictions

- Original source videos (`originals/{videoId}/...`) are stored privately and never exposed by any endpoint.
- Playback authorization (`POST /api/v1/playback/authorize`) verifies entitlement against the exact `videoId` and issues a 5-minute HMAC-SHA256 token bound to `videoId`.
- Cross-video token replay is rejected (`parsed.videoId !== expectedVideoId`).
- Native download controls are disabled (`controlsList="nodownload"`, context menu prevented), and no direct-download endpoint exists.
- **Known Browser Limitations:** Browser-based streaming cannot technically prevent OS-level screen recording or capturing decrypted media frames in memory without hardware-backed DRM (Widevine/FairPlay/PlayReady). The HLS architecture is compatible with adding CENC/DRM packaging in future iterations.

