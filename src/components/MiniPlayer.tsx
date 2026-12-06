import React from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';
import { VideoSurface } from './VideoSurface';

export const MiniPlayer: React.FC = () => {
  const { activeRoute, activePlayUrl, isFullscreenPlayer, isPlaying, playerSettings, globalHeaders, setFullscreenPlayer, setIsPlaying, stopPlayback, updatePlayerSettings } =
    useAppStore(
      useShallow((s) => ({
        activeRoute: s.activeRoute, activePlayUrl: s.activePlayUrl, isFullscreenPlayer: s.isFullscreenPlayer,
        isPlaying: s.isPlaying, playerSettings: s.playerSettings, globalHeaders: s.globalHeaders,
        setFullscreenPlayer: s.setFullscreenPlayer, setIsPlaying: s.setIsPlaying,
        stopPlayback: s.stopPlayback, updatePlayerSettings: s.updatePlayerSettings,
      })),
    );

  if (!activeRoute || !activePlayUrl || isFullscreenPlayer) return null;

  return (
    <div className="glass-panel fixed right-4 bottom-20 z-40 w-72 overflow-hidden rounded-2xl shadow-2xl md:bottom-5 md:w-80">
      <div className="relative aspect-video bg-black">
        <VideoSurface url={activePlayUrl} userAgent={activeRoute.userAgent || globalHeaders.userAgent || undefined} referrer={activeRoute.referrer} muted={playerSettings.muted} volume={playerSettings.volume} playing={isPlaying} className="h-full w-full" />
        <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/80 via-transparent to-black/50 p-2.5 text-white">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold">{activeRoute.name}</span>
            <button onClick={stopPlayback} className="rounded-lg bg-black/50 p-1 hover:bg-red-500/80"><X className="h-3.5 w-3.5" /></button>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <button onClick={() => setIsPlaying(!isPlaying)} className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25">{isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}</button>
              <button onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })} className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25">{playerSettings.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}</button>
            </div>
            <button onClick={() => setFullscreenPlayer(true)} className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium hover:bg-blue-500"><Maximize2 className="h-3 w-3" /> 全屏</button>
          </div>
        </div>
      </div>
    </div>
  );
};
