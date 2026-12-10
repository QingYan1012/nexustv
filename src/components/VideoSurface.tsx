import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { LIMITS } from '../contracts';
import type { FsrFilterMode } from '../types/iptv';
import { buildPlayableUrl, getGatewayInfoUnified, isTauriRuntime } from '../utils/tauriBridge';

interface VideoSurfaceProps {
  url: string | null; reloadKey?: number; userAgent?: string; referrer?: string; udpxyBase?: string;
  fsrMode?: FsrFilterMode; muted?: boolean; volume?: number; playbackSpeed?: number; playing?: boolean; className?: string;
  onStatusChange?: (status: 'loading' | 'playing' | 'error', message?: string) => void;
  onStats?: (stats: { width?: number; height?: number; bitrateKbps?: number }) => void;
}

const DIRECT_EXT_RE = /\.(mp4|mkv|webm|mov|avi|mp3|aac|ts|flv)(\?|$|#)/i;

export const VideoSurface: React.FC<VideoSurfaceProps> = ({
  url, reloadKey = 0, userAgent, referrer, udpxyBase, fsrMode = 'off', muted = false, volume = 0.8, playbackSpeed = 1.0, playing = true, className = '', onStatusChange, onStats,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const cbRef = useRef({ onStatusChange, onStats, playing });
  useEffect(() => { cbRef.current = { onStatusChange, onStats, playing }; }, [onStatusChange, onStats, playing]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !url) return;
    cbRef.current.onStatusChange?.('loading');
    hlsRef.current?.destroy();
    hlsRef.current = null;

    let dead = false;
    const mount = (gwBase?: string) => {
      if (dead) return;
      const playableUrl = buildPlayableUrl(url, userAgent, referrer, udpxyBase, gwBase);
      const isRawTsOrMcast = /^(udp|rtp):\/\//i.test(url) || /\/(udp|rtp)\/[0-9.]+:\d+/i.test(playableUrl);
      const useHls = !isRawTsOrMcast && (/\.m3u8(\?|$|#)/i.test(url) || !DIRECT_EXT_RE.test(url)) && Hls.isSupported() && !video.canPlayType('application/vnd.apple.mpegurl');
      if (useHls) {
        const hls = new Hls({
          enableWorker: true, lowLatencyMode: false, backBufferLength: LIMITS.HLS_BACK_BUFFER_SEC,
          maxBufferLength: LIMITS.HLS_MAX_BUFFER_SEC, maxMaxBufferLength: LIMITS.HLS_MAX_MAX_BUFFER_SEC, maxBufferSize: LIMITS.HLS_MAX_BUFFER_BYTES,
          manifestLoadingTimeOut: 4500, levelLoadingTimeOut: 4500, fragLoadingTimeOut: 6000, manifestLoadingMaxRetry: 1, fragLoadingMaxRetry: 1,
        });
        hlsRef.current = hls;
        hls.loadSource(playableUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => { if (cbRef.current.playing) video.play().catch(() => {}); });
        hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
          const lv = hls.levels[data.level];
          if (lv) cbRef.current.onStats?.({ width: lv.width, height: lv.height, bitrateKbps: Math.round((lv.bitrate || 0) / 1000) });
        });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
          else cbRef.current.onStatusChange?.('error', data.details || 'HLS 流加载失败');
        });
      } else {
        video.src = playableUrl;
        if (cbRef.current.playing) video.play().catch(() => {});
      }
    };
    if (isTauriRuntime()) void getGatewayInfoUnified().then((g) => mount(g?.base_url)); else mount();

    const reportDim = () => { if (video.videoWidth > 0) cbRef.current.onStats?.({ width: video.videoWidth, height: video.videoHeight }); };
    const onPlay = () => { cbRef.current.onStatusChange?.('playing'); reportDim(); };
    const onErr = () => cbRef.current.onStatusChange?.('error', '媒体源无法解码或网络中断');
    video.addEventListener('playing', onPlay);
    video.addEventListener('loadedmetadata', reportDim);
    video.addEventListener('resize', reportDim);
    video.addEventListener('error', onErr);
    return () => {
      dead = true;
      video.removeEventListener('playing', onPlay);
      video.removeEventListener('loadedmetadata', reportDim);
      video.removeEventListener('resize', reportDim);
      video.removeEventListener('error', onErr);
      hlsRef.current?.destroy();
      hlsRef.current = null;
      video.removeAttribute('src');
      video.load();
    };
  }, [url, reloadKey, userAgent, referrer, udpxyBase]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
    v.volume = Math.max(0, Math.min(1, volume));
    v.playbackRate = playbackSpeed;
    if (playing && v.paused && url) v.play().catch(() => {});
    else if (!playing && !v.paused) v.pause();
  }, [muted, volume, playbackSpeed, playing, url]);

  const filterCss = fsrMode === 'fsr' ? 'url(#nexus-fsr-rcas) contrast(1.04) saturate(1.06)' : fsrMode === 'deinterlace' ? 'url(#nexus-deint-blend) url(#nexus-fsr-rcas)' : undefined;
  return (
    <>
      {fsrMode !== 'off' && (
        <svg width="0" height="0" className="pointer-events-none fixed opacity-0" aria-hidden="true">
          <defs>
            <filter id="nexus-fsr-rcas" colorInterpolationFilters="sRGB"><feConvolveMatrix order="3 3" kernelMatrix="0 -0.28 0 -0.28 2.12 -0.28 0 -0.28 0" preserveAlpha="true" /></filter>
            <filter id="nexus-deint-blend" colorInterpolationFilters="sRGB"><feConvolveMatrix order="1 3" kernelMatrix="0.22 0.56 0.22" preserveAlpha="true" /></filter>
          </defs>
        </svg>
      )}
      <video ref={videoRef} style={filterCss ? { filter: filterCss } : undefined} playsInline x-webkit-airplay="allow" className={`bg-black object-contain ${className}`} />
    </>
  );
};
