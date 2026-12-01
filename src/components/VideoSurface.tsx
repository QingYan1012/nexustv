import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { buildPlayableUrl } from '../utils/tauriBridge';

interface VideoSurfaceProps {
  url: string | null;
  reloadKey?: number;
  userAgent?: string;
  referrer?: string;
  muted?: boolean;
  volume?: number;
  playbackSpeed?: number;
  playing?: boolean;
  className?: string;
  onStatusChange?: (status: 'loading' | 'playing' | 'error', message?: string) => void;
  onStats?: (stats: { width?: number; height?: number; bitrateKbps?: number }) => void;
}

export const VideoSurface: React.FC<VideoSurfaceProps> = ({
  url,
  reloadKey = 0,
  userAgent,
  referrer,
  muted = false,
  volume = 0.8,
  playbackSpeed = 1.0,
  playing = true,
  className = '',
  onStatusChange,
  onStats,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !url) return;

    onStatusChange?.('loading');
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const playableUrl = buildPlayableUrl(url, userAgent, referrer);
    const isHls = url.toLowerCase().includes('.m3u8') || Hls.isSupported();
    if (isHls && Hls.isSupported() && !video.canPlayType('application/vnd.apple.mpegurl')) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(playableUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (playing) {
          video.play().catch(() => {});
        }
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => {
        const lvl = hls.levels[data.level];
        if (lvl) {
          onStats?.({
            width: lvl.width,
            height: lvl.height,
            bitrateKbps: Math.round(lvl.bitrate / 1000),
          });
        }
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          onStatusChange?.('error', `流加载失败 (${data.details})`);
        }
      });
    } else {
      video.src = playableUrl;
      if (playing) {
        video.play().catch(() => {});
      }
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [url, reloadKey, userAgent, referrer]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.volume = Math.max(0, Math.min(1, volume));
  }, [muted, volume]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !url) return;
    if (playing) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [playing, url]);

  return (
    <video
      ref={videoRef}
      playsInline
      className={`h-full w-full bg-black object-contain ${className}`}
      onPlaying={() => {
        const v = videoRef.current;
        if (v && v.videoWidth) {
          onStats?.({ width: v.videoWidth, height: v.videoHeight });
        }
        onStatusChange?.('playing');
      }}
      onWaiting={() => onStatusChange?.('loading')}
      onError={() => onStatusChange?.('error', '无法解码或播放当前流')}
    />
  );
};
