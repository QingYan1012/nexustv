import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cast, ChevronDown, ChevronLeft, ChevronUp, ExternalLink, History, ListVideo, Minimize2, Pause, PictureInPicture2, Play, RefreshCw, Star, Volume2, VolumeX, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';
import { formatTimeHM } from '../utils/epgParser';
import { launchMpvExternal } from '../utils/tauriBridge';
import { CastModal } from './CastModal';
import { VideoSurface } from './VideoSurface';
import { VirtualList } from './VirtualList';

export const PlayerOverlay: React.FC = () => {
  const {
    activeChannelKey, activeRoute, activeCatchupProgram, activePlayUrl, isFullscreenPlayer, isPlaying,
    playerSettings, globalHeaders, getMergedChannels, getCurrentProgram, playChannel, switchRoute,
    autoFailoverRoute, setFullscreenPlayer, setIsPlaying, stopPlayback, zapChannel, toggleFavorite, updatePlayerSettings,
  } = useAppStore(
    useShallow((s) => ({
      activeChannelKey: s.activeChannelKey, activeRoute: s.activeRoute, activeCatchupProgram: s.activeCatchupProgram,
      activePlayUrl: s.activePlayUrl, isFullscreenPlayer: s.isFullscreenPlayer, isPlaying: s.isPlaying,
      playerSettings: s.playerSettings, globalHeaders: s.globalHeaders, getMergedChannels: s.getMergedChannels,
      getCurrentProgram: s.getCurrentProgram, playChannel: s.playChannel, switchRoute: s.switchRoute,
      autoFailoverRoute: s.autoFailoverRoute, setFullscreenPlayer: s.setFullscreenPlayer, setIsPlaying: s.setIsPlaying,
      stopPlayback: s.stopPlayback, zapChannel: s.zapChannel, toggleFavorite: s.toggleFavorite,
      updatePlayerSettings: s.updatePlayerSettings, ch: s.channels, src: s.sources, fav: s.favorites, rules: s.cleanerRules,
    })),
  );

  const [osdVisible, setOsdVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState('');
  const [castOpen, setCastOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [retryState, setRetryState] = useState<{ routeId: string; count: number }>({ routeId: '', count: 0 });
  const [streamStatus, setStreamStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | undefined>();
  const [stats, setStats] = useState<{ width?: number; height?: number; bitrateKbps?: number }>({});
  const [toast, setToast] = useState<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const currentRouteId = activeRoute?.id ?? '';
  const retryCount = retryState.routeId === currentRouteId ? retryState.count : 0;
  const mergedChannels = getMergedChannels();
  const currentMerged = useMemo(() => mergedChannels.find((m) => m.key === activeChannelKey) ?? null, [mergedChannels, activeChannelKey]);
  const drawerItems = useMemo(() => {
    const q = drawerQuery.trim().toLowerCase();
    return q ? mergedChannels.filter((m) => m.searchKey.includes(q)) : mergedChannels;
  }, [mergedChannels, drawerQuery]);

  const scheduleOsdHide = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setOsdVisible(false), playerSettings.osdTimeoutSec * 1000);
  }, [playerSettings.osdTimeoutSec]);

  const bumpOsd = useCallback(() => {
    setOsdVisible(true);
    scheduleOsdHide();
  }, [scheduleOsdHide]);

  useEffect(() => {
    if (isFullscreenPlayer) scheduleOsdHide();
    return () => { if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current); };
  }, [isFullscreenPlayer, activePlayUrl, scheduleOsdHide]);

  useEffect(() => {
    if (!isFullscreenPlayer || !isPlaying || streamStatus === 'playing') return;
    const timer = window.setTimeout(() => {
      if (retryCount + 1 < playerSettings.maxRetriesPerRoute) {
        setRetryState({ routeId: currentRouteId, count: retryCount + 1 });
        setReloadKey((k) => k + 1);
      } else {
        setRetryState({ routeId: currentRouteId, count: 0 });
        if (autoFailoverRoute()) setToast('当前线路超时，已自动切换备用线路');
      }
    }, Math.max(3, playerSettings.retryDelaySec) * 1000);
    return () => window.clearTimeout(timer);
  }, [isFullscreenPlayer, isPlaying, streamStatus, retryCount, currentRouteId, playerSettings.retryDelaySec, playerSettings.maxRetriesPerRoute, autoFailoverRoute]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!isFullscreenPlayer) return;
    const onKey = (e: KeyboardEvent) => {
      if (castOpen || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      bumpOsd();
      if (e.key === 'ArrowUp') { e.preventDefault(); zapChannel('prev'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); zapChannel('next'); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setDrawerOpen(true); }
      else if (e.key === 'ArrowRight' && drawerOpen) { e.preventDefault(); setDrawerOpen(false); }
      else if (e.key === ' ') { e.preventDefault(); setIsPlaying(!isPlaying); }
      else if (e.key === 'Escape') {
        if (drawerOpen) setDrawerOpen(false);
        else setFullscreenPlayer(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreenPlayer, castOpen, drawerOpen, isPlaying, bumpOsd, zapChannel, setIsPlaying, setFullscreenPlayer]);

  if (!isFullscreenPlayer || !activeRoute || !activePlayUrl) return null;

  const shownProg = activeCatchupProgram ?? getCurrentProgram(activeRoute);
  const openExternalMpv = async () => {
    try {
      await launchMpvExternal({ url: activePlayUrl, title: currentMerged?.displayName ?? activeRoute.name, userAgent: activeRoute.userAgent || globalHeaders.userAgent || undefined, referrer: activeRoute.referrer });
      setToast('已唤起外部 libmpv 播放器');
    } catch (e) { setToast(e instanceof Error ? e.message : '调用 mpv 失败'); }
  };
  const togglePip = async () => {
    const v = document.querySelector('video');
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (v) await v.requestPictureInPicture();
    } catch { setToast('当前环境不支持画中画'); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black text-white select-none" onMouseMove={bumpOsd} onClick={bumpOsd}>
      <VideoSurface
        url={activePlayUrl} reloadKey={reloadKey} userAgent={activeRoute.userAgent || globalHeaders.userAgent || undefined}
        referrer={activeRoute.referrer} muted={playerSettings.muted} volume={playerSettings.volume}
        playbackSpeed={playerSettings.playbackSpeed} playing={isPlaying}
        onStatusChange={(st, msg) => { setStreamStatus(st); setErrorMsg(msg); }} onStats={setStats} className="h-full w-full"
      />
      {toast && <div className="fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-blue-600/90 px-4 py-1.5 text-xs font-medium shadow-xl">{toast}</div>}
      {streamStatus !== 'playing' && isPlaying && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45">
          <RefreshCw className="h-8 w-8 animate-spin text-blue-400" />
          <p className="mt-2 text-xs text-slate-200">
            {streamStatus === 'error' ? `${errorMsg || '连接异常'} · 重连 (${retryCount + 1}/${playerSettings.maxRetriesPerRoute})` : '正在缓冲高速直播流...'}
          </p>
        </div>
      )}

      {drawerOpen && (
        <div className="absolute inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-white/10 bg-[#0B0D12]/92 p-3 backdrop-blur-xl sm:w-80" onClick={(e) => e.stopPropagation()}>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-200">快速换台 ({drawerItems.length})</span>
            <button onClick={() => setDrawerOpen(false)} className="rounded-lg p-1 hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
          </div>
          <input value={drawerQuery} onChange={(e) => setDrawerQuery(e.target.value)} placeholder="筛选频道..." className="mb-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white focus:outline-none" />
          <VirtualList
            items={drawerItems} itemHeight={50} className="flex-1 pr-1"
            renderItem={(ch, idx) => (
              <button key={ch.key} onClick={() => playChannel(ch)} className={`flex h-[46px] w-full items-center justify-between rounded-xl px-2.5 text-left text-xs ${ch.key === activeChannelKey ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-white/10'}`}>
                <span className="truncate font-medium">{playerSettings.showChannelNumbers ? `${idx + 1}. ` : ''}{ch.displayName}</span>
                <span className="ml-2 shrink-0 text-[10px] opacity-75">{ch.routes.length}路</span>
              </button>
            )}
          />
        </div>
      )}

      {osdVisible && (
        <div style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/75 via-transparent to-black/85 p-3 sm:p-6">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button onClick={() => setFullscreenPlayer(false)} className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"><Minimize2 className="h-3.5 w-3.5" /> 小窗返回</button>
              <button onClick={() => setDrawerOpen((v) => !v)} className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"><ListVideo className="h-3.5 w-3.5" /> 频道抽屉</button>
              {activeCatchupProgram && currentMerged && (
                <button onClick={() => playChannel(currentMerged, activeRoute)} className="flex items-center gap-1 rounded-xl bg-amber-500/20 px-3 py-1.5 text-xs text-amber-300 hover:bg-amber-500/30"><History className="h-3.5 w-3.5" /> 回看中 · 返回实时直播</button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {currentMerged && (
                <button onClick={() => toggleFavorite(currentMerged.key)} className={`rounded-xl p-2 ${currentMerged.isFavorite ? 'bg-amber-500/25 text-amber-300' : 'bg-white/10 hover:bg-white/20'}`} title="收藏">
                  <Star className="h-4 w-4" fill={currentMerged.isFavorite ? 'currentColor' : 'none'} />
                </button>
              )}
              <button onClick={togglePip} className="rounded-xl bg-white/10 p-2 hover:bg-white/20" title="画中画"><PictureInPicture2 className="h-4 w-4" /></button>
              <button onClick={() => setCastOpen(true)} className="rounded-xl bg-white/10 p-2 hover:bg-white/20" title="DLNA 投屏"><Cast className="h-4 w-4" /></button>
              <button onClick={openExternalMpv} className="hidden items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs hover:bg-white/20 sm:flex"><ExternalLink className="h-3.5 w-3.5" /> MPV</button>
              <button onClick={stopPlayback} className="rounded-xl bg-red-500/80 p-2 hover:bg-red-500" title="关闭"><X className="h-4 w-4" /></button>
            </div>
          </div>

          <div style={{ backgroundColor: `rgba(12, 15, 22, ${playerSettings.osdOpacity})` }} className="pointer-events-auto mx-auto w-full max-w-4xl rounded-3xl border border-white/15 p-3.5 backdrop-blur-xl sm:p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-bold sm:text-lg">{currentMerged?.displayName ?? activeRoute.name}</h2>
                  <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[11px] text-blue-300">{activeRoute.group}</span>
                  {stats.height && <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[11px] text-cyan-300">{stats.height}p</span>}
                  {stats.bitrateKbps ? <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] text-emerald-300">{stats.bitrateKbps} kbps</span> : null}
                </div>
                <p className="mt-1 truncate text-xs text-slate-300">
                  {shownProg ? `${formatTimeHM(shownProg.start)} - ${formatTimeHM(shownProg.end)} · ${shownProg.title}` : `来源：${activeRoute.sourceName}`}
                </p>
              </div>
              {currentMerged && currentMerged.routes.length > 1 && (
                <div className="flex max-w-full flex-wrap gap-1.5">
                  {currentMerged.routes.map((r, i) => (
                    <button key={r.id} onClick={() => switchRoute(currentMerged.key, r)} className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${r.id === activeRoute.id ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}>
                      线路{i + 1}{r.quality ? ` · ${r.quality}` : ''}{r.latencyMs ? ` (${r.latencyMs}ms)` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <div className="flex items-center gap-2">
                <button onClick={() => zapChannel('prev')} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><ChevronUp className="h-4 w-4" /></button>
                <button onClick={() => setIsPlaying(!isPlaying)} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold hover:bg-blue-500">{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
                <button onClick={() => zapChannel('next')} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><ChevronDown className="h-4 w-4" /></button>
                <button onClick={() => setReloadKey((k) => k + 1)} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><RefreshCw className="h-4 w-4" /></button>
              </div>
              <div className="flex items-center gap-2.5">
                <button onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })} className="rounded-xl bg-white/10 p-2 hover:bg-white/20">
                  {playerSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input type="range" min={0} max={1} step={0.05} value={playerSettings.muted ? 0 : playerSettings.volume} onChange={(e) => updatePlayerSettings({ volume: Number(e.target.value), muted: false })} className="hidden w-24 accent-blue-500 sm:block" />
                {([1, 1.25, 1.5] as const).map((spd) => (
                  <button key={spd} onClick={() => updatePlayerSettings({ playbackSpeed: spd })} className={`rounded-lg px-2 py-1 text-[11px] ${playerSettings.playbackSpeed === spd ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-300'}`}>{spd}x</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      <CastModal open={castOpen} onClose={() => setCastOpen(false)} route={activeRoute} streamUrl={activePlayUrl} />
    </div>
  );
};
