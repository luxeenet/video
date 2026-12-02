# Testing Strategy & Results

## Test Suites

1. **`@ppv/shared` (`packages/shared/src/schemas.test.ts`):**
   - Tanzanian phone normalization (`07...`, `+255...`, `7...`, invalid numbers)
   - Integer TZS formatting
   - Duration formatting & slugification
2. **`@ppv/storage` (`packages/storage/src/local.test.ts`):**
   - Put/get/exists/delete lifecycle
   - Path traversal rejection (`../`)
   - Public URL generation
3. **`@ppv/payment-providers` (`packages/payment-providers/src/sonicpesa.test.ts`):**
   - SonicPesa status mapping (`SUCCESS`, `PENDING`, `CANCELLED`, `REJECTED`)
   - `createOrder` contract verification with mocked `fetch`
   - HMAC-SHA256 webhook signature verification & rejection of invalid/missing signatures
4. **`@ppv/video-processing` (`packages/video-processing/src/index.test.ts`):**
   - Adaptive rendition selection based on source height
5. **`@ppv/api` (`apps/api/src/app.test.ts`):**
   - Free video playback authorization
   - Paid video blocked without entitlement (`403 PAYMENT_REQUIRED`)
   - Cross-video playback token attack rejected (`403`)
   - Original video file access blocked (`403`)
   - Full purchase -> SonicPesa webhook -> invalid signature (`401`) -> mismatched amount (`400`) -> valid settlement -> duplicate callback idempotency (1 entitlement) -> manifest delivery
   - Admin RBAC enforcement (`401` unauthenticated, `200` authenticated)

