export type AccessType = 'FREE' | 'PAID';

export type VideoStatus =
  | 'DRAFT'
  | 'PROCESSING'
  | 'READY'
  | 'PUBLISHED'
  | 'UNPUBLISHED'
  | 'FAILED';

export type PurchaseStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED';

export type EntitlementStatus = 'ACTIVE' | 'REVOKED';

export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'EDITOR';

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface PublicBrandSettings {
  brandName: string;
  brandTagline: string;
  supportEmail: string;
  currency: 'TZS';
  showCreatorCtaOnHome?: boolean;
}

export interface VideoSummaryDTO {
  id: string;
  title: string;
  slug: string;
  description: string;
  durationSeconds: number;
  accessType: AccessType;
  priceTzs: number;
  currency: 'TZS';
  status: VideoStatus;
  isFeatured: boolean;
  viewCount: number;
  tags: string[];
  staticThumbnailUrl: string | null;
  animatedThumbnailUrl: string | null;
  previewClipUrl: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface PlatformSummaryDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  templateId: string;
}

export interface VideoDetailDTO extends VideoSummaryDTO {
  hasAccess: boolean;
  availableResolutions: string[];
  platform?: PlatformSummaryDTO | null;
}

