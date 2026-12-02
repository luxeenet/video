# Video Upload, Processing & Streaming Pipeline

## Upload Flow

1. Admin submits video metadata (`POST /api/v1/admin/videos`).
2. Frontend initiates upload (`POST /api/v1/admin/uploads/initiate`).
   - If `STORAGE_DRIVER=s3`, backend returns a 1-hour presigned `PUT` URL so large files upload directly from browser to private S3 without buffering in API memory.
   - If `STORAGE_DRIVER=local`, frontend streams 5MB binary chunks to `PUT /api/v1/admin/uploads/:uploadId/chunk`.
3. Finalization (`POST /api/v1/admin/uploads/:uploadId/complete`) marks the video `PROCESSING` and enqueues a BullMQ job on `video-processing`.

## FFmpeg Transcoding (`apps/worker` + `@ppv/video-processing`)

1. Worker downloads the private original (`originals/{videoId}/source.*`) to an isolated temp directory.
2. `ffprobe` inspects source resolution, duration, and audio streams.
3. Adaptive renditions are selected up to source height: `360p` (800k), `480p` (1400k), `720p` (2800k), `1080p` (5000k).
4. FFmpeg generates H.264 (`libx264`, `veryfast`, 6s independent segments) + AAC HLS playlists and a `master.m3u8`.
5. If no static thumbnail was uploaded, FFmpeg extracts an optimized `.webp` frame automatically.
6. All HLS files are uploaded to private storage under `hls/{videoId}/`, `VideoVariant` rows are saved, and the video transitions to `READY`.

## Thumbnail Optimization

- **Static thumbnails** (JPG/PNG/WebP) are resized/compressed to WebP (`max width 1280px`).
- **Animated thumbnails** (GIF/WebP/MP4) are compressed to 4-second `480px` 12fps animated WebP.
- Mobile devices and `prefers-reduced-motion` users only load static thumbnails.

