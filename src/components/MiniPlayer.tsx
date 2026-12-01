import React from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { VideoSurface } from './VideoSurface';

export const MiniPlayer: React.FC = () => {
  const activeRoute = useAppStore((s) => s.activeRoute);
  const activePlayUrl = useAppStore((s) => s.activePlayUrl);
  const isFullscreenPlayer = useAppStore((s) => s.isFullscreenPlayer);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const playerSettings = useAppStore((s) => s.playerSettings);
  const globalHeaders = useAppStore((s) => s.globalHeaders);
  const getCurrentProgram = useAppStore((s) => s.getCurrentProgram);
  const setFullscreenPlayer = useAppStore((s) => s.setFullscreenPlayer);
  const setIsPlaying = useAppStore((s) => s.setIsPlaying);
  const updatePlayerSettings = useAppStore((s) => s.updatePlayerSettings);
  const stopPlayback = useAppStore((s) => s.stopPlayback);

  if (!activeRoute || !activePlayUrl || isFullscreenPlayer) return null;

  const prog = getCurrentProgram(activeRoute);

  return (
    <div className="glass-panel fixed right-4 bottom-20 z-30 w-80 overflow-hidden rounded-2xl shadow-2xl transition-all md:right-6 md:bottom-6">
      <div
        className="relative aspect-video w-full cursor-pointer bg-black"
        onClick={() => setFullscreenPlayer(true)}
      >
        <VideoSurface
          url={activePlayUrl}
          userAgent={activeRoute.userAgent || globalHeaders.userAgent || undefined}
          referrer={activeRoute.referrer}
          playing={isPlaying}
          muted={playerSettings.muted}
          volume={playerSettings.volume}
        />
        <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
          LIVE
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setFullscreenPlayer(true);
          }}
          title="展开全屏播放器"
          className="absolute top-2 right-2 rounded-lg bg-black/60 p-1.5 text-white/90 backdrop-blur hover:bg-blue-600"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {activeRoute.name}
          </div>
          <div className="truncate text-xs text-[var(--text-muted)]">
            {prog ? prog.title : activeRoute.group}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {playerSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={stopPlayback}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
