# Database Schema Documentation

Managed with **PostgreSQL 16** and **Prisma ORM** (`packages/database/prisma/schema.prisma`).

## Core Models

- **`Admin` & `AdminSession`**: Role-based (`SUPER_ADMIN`, `ADMIN`, `EDITOR`) administrator accounts with `scrypt` password hashes and expiring session token hashes.
- **`Category`**: Video categories with unique `slug` and `sortOrder`.
- **`Video`**: Core catalog entity with `accessType` (`FREE` | `PAID`), integer `priceTzs`, `currency` (`TZS`), `status` (`DRAFT` | `PROCESSING` | `READY` | `PUBLISHED` | `UNPUBLISHED` | `FAILED`), thumbnail keys, and `hlsMasterKey`.
- **`VideoRelation`**: Curated many-to-many self-relation for admin-selected related videos.
- **`VideoAsset` & `VideoVariant`**: Tracks original uploads, HLS master playlists, and individual adaptive resolutions (`360p`, `480p`, `720p`, `1080p`).
- **`UploadSession`**: Tracks chunked or presigned video upload progress.
- **`AnonymousSession`**: Cookie-backed anonymous viewer sessions (stores SHA-256 hash of session token).
- **`Purchase`**: One-to-one with a single `Video`. Stores integer `amountTzs` snapshot at purchase time, unique `reference` (`PPV-YYYYMMDD-XXXXXXXX`), `buyerPhone` (`255XXXXXXXXX`), `providerOrderId`, and `PurchaseStatus`.
- **`PaymentTransaction` & `PaymentWebhook`**: Immutable financial audit trail and raw webhook log with signature verification status.
- **`ViewingEntitlement`**: Unique per `purchaseId` (`@unique` constraint guarantees at most 1 entitlement per purchase). Stores `accessTokenHash` (SHA-256) and `status` (`ACTIVE` | `REVOKED`).
- **`VideoView` & `AdminAuditLog` & `PlatformSetting`**: View tracking, admin action audit trail, and runtime brand configuration.

## Financial Integrity Rules

- All monetary values are stored as integer `TZS` (`Int`).
- Purchases use `onDelete: Restrict` against `Video` so financial records are never deleted when a video is unpublished or removed.
- Payment settlement and entitlement creation execute inside `prisma.$transaction`.

