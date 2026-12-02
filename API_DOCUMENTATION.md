# API Documentation (`/api/v1`)

Base URL: `/api/v1`

## Public Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Database, Redis, and storage health check |
| `GET` | `/settings/public` | Configurable brand name, tagline, support email |
| `GET` | `/categories` | List categories with published video counts |
| `GET` | `/videos` | Paginated published videos (`sort`, `category`, `accessType`, `page`, `limit`) |
| `GET` | `/videos/search` | Search published videos (`q`, `category`, `accessType`) |
| `GET` | `/videos/:slug` | Single published video detail + `hasAccess` for current session |
| `GET` | `/videos/:id/related` | Admin-curated + category fallback related videos |
| `POST` | `/videos/:id/view` | Record a video view (rate-limited) |

## Purchase & SonicPesa Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/purchases` | Create `INITIATED` purchase using authoritative DB price |
| `GET` | `/purchases/:reference` | Get purchase summary and entitlement status |
| `POST` | `/payments/sonicpesa/initiate` | Trigger SonicPesa USSD Push (`POST /payment/create_order`) |
| `POST` | `/webhooks/sonicpesa` | SonicPesa webhook receiver (HMAC-SHA256 verified, idempotent) |
| `GET` | `/payments/:reference/status` | Poll/reconcile payment status |
| `POST` | `/access/recover` | Recover access via `reference` + `buyerPhone` |
| `GET` | `/access/token/:token` | Validate private access token & bind to session |

## Streaming Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/playback/authorize` | Validate free video or active entitlement -> return 5-min signed manifest URL |
| `GET` | `/stream/:videoId/*` | Serve signed HLS `.m3u8` (with rewritten segment URLs) and `.ts` segments |
| `GET` | `/assets/public/*` | Serve public thumbnails/previews (blocks `originals/` and `hls/`) |

## Admin Endpoints (Cookie `ppv_admin_sid` + RBAC)

- `POST /admin/auth/login`, `POST /admin/auth/logout`, `GET /admin/auth/me`
- `GET /admin/dashboard`
- `GET|POST /admin/videos`, `GET|PATCH|DELETE /admin/videos/:id`
- `POST /admin/uploads/initiate`, `PUT /admin/uploads/:uploadId/chunk`, `POST /admin/uploads/:uploadId/complete`
- `POST /admin/videos/:id/thumbnails?kind=static|animated|preview`
- `GET|POST /admin/categories`, `PATCH|DELETE /admin/categories/:id`
- `GET /admin/transactions`, `GET /admin/purchases`, `POST /admin/purchases/:id/revoke`
- `GET /admin/analytics`
- `GET|PATCH /admin/settings`
- `GET|POST /admin/admin-users`, `PATCH /admin/admin-users/:id`
- `GET /admin/audit-logs`

