import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

export interface RenditionPreset {
  name: '360p' | '480p' | '720p' | '1080p';
  width: number;
  height: number;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  maxRateKbps: number;
  bufSizeKbps: number;
}

export const RENDITION_PRESETS: RenditionPreset[] = [
  {
    name: '360p',
    width: 640,
    height: 360,
    videoBitrateKbps: 800,
    audioBitrateKbps: 96,
    maxRateKbps: 856,
    bufSizeKbps: 1200,
  },
  {
    name: '480p',
    width: 854,
    height: 480,
    videoBitrateKbps: 1400,
    audioBitrateKbps: 128,
    maxRateKbps: 1498,
    bufSizeKbps: 2100,
  },
  {
    name: '720p',
    width: 1280,
    height: 720,
    videoBitrateKbps: 2800,
    audioBitrateKbps: 128,
    maxRateKbps: 2996,
    bufSizeKbps: 4200,
  },
  {
    name: '1080p',
    width: 1920,
    height: 1080,
    videoBitrateKbps: 5000,
    audioBitrateKbps: 192,
    maxRateKbps: 5350,
    bufSizeKbps: 7500,
  },
];

export interface VideoProbeResult {
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface TranscodeResult {
  durationSeconds: number;
  masterPlaylistPath: string;
  variants: Array<{
    resolution: string;
    width: number;
    height: number;
    bitrateKbps: number;
    playlistRelativePath: string;
  }>;
}

export function getFfmpegBinary(): string {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  const staticPath = ffmpegStatic as unknown as string | null;
  if (staticPath) return staticPath;
  return 'ffmpeg';
}

export function getFfprobeBinary(): string {
  if (process.env.FFPROBE_PATH) return process.env.FFPROBE_PATH;
  if (ffprobeStatic?.path) return ffprobeStatic.path;
  return 'ffprobe';
}

export function selectTargetRenditions(sourceHeight: number): RenditionPreset[] {
  const eligible = RENDITION_PRESETS.filter((r) => r.height <= sourceHeight);
  if (eligible.length === 0) {
    return [RENDITION_PRESETS[0]!];
  }
  return eligible;
}

function runCommand(bin: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    proc.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${path.basename(bin)} exited with code ${code}: ${stderr.slice(-800)}`));
      }
    });
  });
}

export async function probeVideo(inputPath: string): Promise<VideoProbeResult> {
  const { stdout } = await runCommand(getFfprobeBinary(), [
    '-v',
    'error',
    '-show_entries',
    'format=duration:stream=codec_type,width,height',
    '-of',
    'json',
    inputPath,
  ]);

  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
  };

  const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
  const hasAudio = Boolean(parsed.streams?.some((s) => s.codec_type === 'audio'));
  const duration = Math.max(0, Math.round(Number(parsed.format?.duration || 0)));

  return {
    durationSeconds: duration,
    width: videoStream?.width ?? 1280,
    height: videoStream?.height ?? 720,
    hasAudio,
  };
}

function findWatermarkFontFile(): string | null {
  const candidates = [
    '/usr/share/fonts/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/ttf-dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    'C:/Windows/Fonts/arial.ttf',
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

export async function transcodeToHls(options: {
  inputPath: string;
  outputDir: string;
  watermarkText?: string;
}): Promise<TranscodeResult> {
  const { inputPath, outputDir, watermarkText } = options;
  await mkdir(outputDir, { recursive: true });

  const probe = await probeVideo(inputPath);
  const renditions = selectTargetRenditions(probe.height);
  const ffmpegBin = getFfmpegBinary();
  const fontFile = watermarkText ? findWatermarkFontFile() : null;

  const variants: TranscodeResult['variants'] = [];

  for (const r of renditions) {
    const variantDir = path.join(outputDir, r.name);
    await mkdir(variantDir, { recursive: true });

    const playlistPath = path.join(variantDir, 'index.m3u8');
    const segmentPattern = path.join(variantDir, 'seg_%04d.ts');

    const scaleFilter = `scale=-2:${r.height}:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2`;
    const drawtextFont = fontFile ? `fontfile='${fontFile.replace(/:/g, '\\:')}':` : '';
    const vf =
      watermarkText && (fontFile || process.platform !== 'linux')
        ? `${scaleFilter},drawtext=${drawtextFont}text='${watermarkText.replace(/'/g, "\\'")}':fontcolor=white@0.35:fontsize=18:x=w-tw-16:y=h-th-16`
        : scaleFilter;

    const args = [
      '-y',
      '-i',
      inputPath,
      '-vf',
      vf,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-profile:v',
      'main',
      '-crf',
      '22',
      '-b:v',
      `${r.videoBitrateKbps}k`,
      '-maxrate',
      `${r.maxRateKbps}k`,
      '-bufsize',
      `${r.bufSizeKbps}k`,
      '-g',
      '48',
      '-keyint_min',
      '48',
      '-sc_threshold',
      '0',
    ];

    if (probe.hasAudio) {
      args.push('-c:a', 'aac', '-b:a', `${r.audioBitrateKbps}k`, '-ac', '2', '-ar', '48000');
    } else {
      args.push('-an');
    }

    args.push(
      '-f',
      'hls',
      '-hls_time',
      '6',
      '-hls_playlist_type',
      'vod',
      '-hls_flags',
      'independent_segments',
      '-hls_segment_filename',
      segmentPattern,
      playlistPath
    );

    await runCommand(ffmpegBin, args);

    variants.push({
      resolution: r.name,
      width: r.width,
      height: r.height,
      bitrateKbps: r.videoBitrateKbps + (probe.hasAudio ? r.audioBitrateKbps : 0),
      playlistRelativePath: `${r.name}/index.m3u8`,
    });
  }

  const masterLines = ['#EXTM3U', '#EXT-X-VERSION:3'];
  for (const v of variants) {
    masterLines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${v.bitrateKbps * 1000},RESOLUTION=${v.width}x${v.height}`,
      v.playlistRelativePath
    );
  }

  const masterPlaylistPath = path.join(outputDir, 'master.m3u8');
  await writeFile(masterPlaylistPath, masterLines.join('\n') + '\n', 'utf8');

  return {
    durationSeconds: probe.durationSeconds,
    masterPlaylistPath,
    variants,
  };
}

export async function extractStaticThumbnail(
  inputPath: string,
  outputPath: string,
  timestampSeconds = 2
): Promise<void> {
  await mkdir(path.dirname(outputPath), { recursive: true });
  await runCommand(getFfmpegBinary(), [
    '-y',
    '-ss',
    String(Math.max(0, timestampSeconds)),
    '-i',
    inputPath,
    '-vframes',
    '1',
    '-vf',
    'scale=1280:-2',
    '-q:v',
    '80',
    outputPath,
  ]);
}

export async function optimizeStaticImage(inputPath: string, outputPath: string): Promise<void> {
  await mkdir(path.dirname(outputPath), { recursive: true });
  await runCommand(getFfmpegBinary(), [
    '-y',
    '-i',
    inputPath,
    '-vf',
    "scale='min(1280,iw)':-2",
    '-q:v',
    '82',
    outputPath,
  ]);
}

export async function optimizeAnimatedPreview(inputPath: string, outputWebpPath: string): Promise<void> {
  await mkdir(path.dirname(outputWebpPath), { recursive: true });
  await runCommand(getFfmpegBinary(), [
    '-y',
    '-i',
    inputPath,
    '-t',
    '4',
    '-vf',
    'fps=12,scale=480:-2:flags=lanczos',
    '-loop',
    '0',
    '-q:v',
    '60',
    outputWebpPath,
  ]);
}

