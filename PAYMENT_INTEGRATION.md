# SonicPesa Payment Integration

## Provider Contract (Verified)

- **Base URL:** `https://api.sonicpesa.com/api/v1`
- **Authentication:** `X-API-KEY: <SONICPESA_API_KEY>` and `X-API-SECRET: <SONICPESA_API_SECRET>`
- **Supported Methods:** Tanzanian Mobile Money USSD Push (M-Pesa, Tigo Pesa, Airtel Money, Halopesa)
- **Currency:** `TZS` (integer amounts only)
- **Phone Format:** `255XXXXXXXXX` (automatically normalized from `07...` / `+255...`)

### Endpoints Used

1. **Create Order (`POST /payment/create_order`)**
   - Payload: `{ buyer_name, buyer_email, buyer_phone, amount, currency: "TZS" }`
   - Returns `data.order_id` and initial `PENDING` status.
2. **Order Status (`POST /payment/order_status`)**
   - Payload: `{ order_id }`
   - Reads `data.payment_status` (fallback `data.status`) and maps `SUCCESS` -> `PAID`, `PENDING` -> `PENDING`, `CANCELLED` -> `CANCELLED`, `REJECTED` -> `FAILED`.
3. **Webhook (`POST /api/v1/webhooks/sonicpesa`)**
   - Header: `X-Sonicpesa-Signature` (HMAC-SHA256 hex digest of raw request body using `SONICPESA_WEBHOOK_SECRET` / `SONICPESA_API_SECRET`).
   - Verified via `crypto.timingSafeEqual`.
   - Idempotent: duplicate callbacks for an already-`PAID` purchase return `200 OK` without creating duplicate entitlements.

## Switching from Mock to Live Mode

Set in `.env`:
```env
PAYMENT_PROVIDER_MODE=sonicpesa
SONICPESA_API_KEY=your_live_key
SONICPESA_API_SECRET=your_live_secret
SONICPESA_WEBHOOK_SECRET=your_webhook_secret
```
And configure your SonicPesa dashboard webhook URL to `https://your-domain.com/api/v1/webhooks/sonicpesa`.

