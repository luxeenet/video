'use client';

import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Loader2,
  AlertCircle,
  Settings,
} from 'lucide-react';
import { formatDuration } from '@ppv/shared';
import { getPlayerTheme } from '@/lib/templates';

interface VideoPlayerProps {
  videoId: string;
  manifestUrl: string;
  posterUrl?: string | null;
  templateId?: string | null;
  onViewRecorded?: () => void;
}

export function VideoPlayer({ videoId, manifestUrl, posterUrl, templateId, onViewRecorded }: VideoPlayerProps) {
  const theme = getPlayerTheme(templateId);
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const viewSentRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [levels, setLevels] = useState<Array<{ index: number; height: number }>>([]);
  const [currentLevel, setCurrentLevel] = useState(-1); // -1 = Auto
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<string>('16 / 9');
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !manifestUrl) return;

    setLoading(true);
    setError(null);
    setHasStarted(false);
    setPosterFailed(false);

    const storageKey = `ppv_resume_${videoId}`;
    const savedTime = Number(localStorage.getItem(storageKey) || '0');

    const restorePosition = () => {
      if (savedTime > 5 && video.duration && savedTime < video.duration - 10) {
        video.currentTime = savedTime;
      }
    };

    const isHlsStream = manifestUrl.includes('.m3u8');

    if (isHlsStream && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: -1,
        capLevelToPlayerSize: true,
      });
      hlsRef.current = hls;
      hls.loadSource(manifestUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setLoading(false);
        const mapped = hls.levels.map((lvl, idx) => ({
          index: idx,
          height: lvl.height || 0,
        }));
        setLevels(mapped);
        restorePosition();
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setError('Unable to load video stream. Your playback session may have expired.');
          setLoading(false);
        }
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (!isHlsStream || video.canPlayType('application/vnd.apple.mpegurl')) {
      setLevels([]);
      video.src = manifestUrl;
      const onLoaded = () => {
        setLoading(false);
        restorePosition();
      };
      const onErr = () => {
        setError('Unable to load video stream.');
        setLoading(false);
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('canplay', onLoaded);
      video.addEventListener('error', onErr);
      return () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('canplay', onLoaded);
        video.removeEventListener('error', onErr);
      };
    }

    setError('HLS playback is not supported in this browser.');
    setLoading(false);
  }, [videoId, manifestUrl]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Number(e.target.value);
    video.currentTime = next;
    setCurrentTime(next);
  };

  const changeSpeed = (rate: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
    setPlaybackRate(rate);
  };

  const changeQuality = (levelIndex: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
      setCurrentLevel(levelIndex);
    }
    setShowSettings(false);
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      await container.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      style={isFullscreen ? undefined : { aspectRatio }}
      className={`relative mx-auto overflow-hidden bg-black select-none ${
        isFullscreen
          ? 'h-full w-full'
          : isPortrait
            ? 'w-full max-w-[440px] max-h-[78vh] rounded-xl'
            : 'w-full max-h-[80vh] rounded-xl'
      }`}
    >
      <video
        ref={videoRef}
        playsInline
        controlsList="nodownload noplaybackrate"
        disablePictureInPicture
        onClick={togglePlay}
        onPlay={() => {
          setPlaying(true);
          setHasStarted(true);
          if (!viewSentRef.current) {
            viewSentRef.current = true;
            onViewRecorded?.();
          }
        }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (!v) return;
          setCurrentTime(v.currentTime);
          if (Math.floor(v.currentTime) % 5 === 0) {
            localStorage.setItem(`ppv_resume_${videoId}`, String(Math.floor(v.currentTime)));
          }
        }}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (v) {
            setDuration(v.duration || 0);
            if (v.videoWidth > 0 && v.videoHeight > 0) {
              setAspectRatio(`${v.videoWidth} / ${v.videoHeight}`);
              setIsPortrait(v.videoHeight > v.videoWidth);
            }
          }
        }}
        className="h-full w-full object-contain cursor-pointer"
      />

      {!hasStarted && posterUrl && !posterFailed && !error && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-black">
          <img
            src={posterUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover blur-2xl scale-110 opacity-45"
          />
          <img
            src={posterUrl}
            alt=""
            onError={() => setPosterFailed(true)}
            className="absolute inset-0 h-full w-full object-contain"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/25" />
        </div>
      )}

      {loading && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
          <Loader2 className="h-9 w-9 animate-spin text-white" />
        </div>
      )}

      {!playing && !loading && !error && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/30"
        >
          <span className={`flex h-14 w-14 items-center justify-center rounded-full shadow-xl backdrop-blur-sm transition-transform hover:scale-105 ${theme.playBtnClass}`}>
            <Play className="h-6 w-6 fill-current ml-0.5" />
          </span>
        </button>
      )}

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gray-950/90 p-4 text-center text-white">
          <AlertCircle className="h-8 w-8 text-red-400" />
          <p className="text-sm font-medium">{error}</p>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 pb-2.5 pt-8">
        <input
          type="range"
          min={0}
          max={duration || 100}
          value={currentTime}
          onChange={handleSeek}
          aria-label="Seek video"
          className={`mb-2 h-1 w-full cursor-pointer ${theme.rangeAccentClass}`}
        />

        <div className="flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="rounded p-1 hover:bg-white/15"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="rounded p-1 hover:bg-white/15"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <span className="text-xs tabular-nums text-gray-200">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettings(!showSettings)}
              aria-label="Playback settings"
              className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-white/15"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{currentLevel === -1 ? 'Auto' : `${levels[currentLevel]?.height ?? ''}p`}</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="rounded p-1 hover:bg-white/15"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>

            {showSettings && (
              <div className="absolute bottom-9 right-0 w-44 rounded-md border border-gray-700 bg-gray-900 p-2 text-xs shadow-lg">
                {levels.length > 0 && (
                  <>
                    <p className="mb-1 px-1.5 font-semibold text-gray-400">Quality</p>
                    <button
                      type="button"
                      onClick={() => changeQuality(-1)}
                      className={`block w-full rounded px-2 py-1 text-left ${
                        currentLevel === -1 ? theme.activeSettingClass : 'hover:bg-gray-800'
                      }`}
                    >
                      Auto
                    </button>
                    {levels.map((lvl) => (
                      <button
                        key={lvl.index}
                        type="button"
                        onClick={() => changeQuality(lvl.index)}
                        className={`block w-full rounded px-2 py-1 text-left ${
                          currentLevel === lvl.index ? theme.activeSettingClass : 'hover:bg-gray-800'
                        }`}
                      >
                        {lvl.height}p
                      </button>
                    ))}
                  </>
                )}
                <p className={`${levels.length > 0 ? 'mt-2 ' : ''}mb-1 px-1.5 font-semibold text-gray-400`}>Speed</p>
                <div className="grid grid-cols-4 gap-1">
                  {[0.75, 1, 1.25, 1.5].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => changeSpeed(rate)}
                      className={`rounded py-1 text-center ${
                        playbackRate === rate ? theme.activeSettingClass : 'hover:bg-gray-800'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

