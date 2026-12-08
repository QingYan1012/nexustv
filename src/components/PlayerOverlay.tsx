import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cast, ChevronDown, ChevronLeft, ChevronUp, ExternalLink, History, Layers, ListVideo, Minimize2, Pause, PictureInPicture2, Play, RefreshCw, Smartphone, Star, Volume2, VolumeX, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatTimeHM } from '../utils/epgParser';
import { isDesktopTauriRuntime, launchMpvExternal, setDeviceOrientation, setImmersiveMode } from '../utils/tauriBridge';
import { CastModal } from './Overlays';
import { VideoSurface } from './VideoSurface';
import { VirtualList } from './VirtualList';

export const PlayerOverlay: React.FC = () => {
  const {
    activeChannelKey, activeRoute, activeCatchupProgram, activePlayUrl, isFullscreenPlayer, isPlaying,
    playerSettings, globalHeaders, getMergedChannels, getCurrentProgram, playChannel, switchRoute, cycleRoute,
    autoFailoverRoute, setFullscreenPlayer, setIsPlaying, stopPlayback, zapChannel, toggleFavorite, updatePlayerSettings,
  } = useAppStore();

  const [osdVisible, setOsdVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState('');
  const [castOpen, setCastOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [brightness, setBrightness] = useState(1);
  const [retryState, setRetryState] = useState<{ routeId: string; count: number }>({ routeId: '', count: 0 });
  const [streamStatus, setStreamStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | undefined>();
  const [stats, setStats] = useState<{ width?: number; height?: number; bitrateKbps?: number }>({});
  const [toast, setToast] = useState<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const oriRef = useRef<'auto' | 'landscape' | 'portrait'>('auto');
  const gestureRef = useRef<{ y: number; zone: 'left' | 'mid' | 'right'; startVal: number; moved: boolean } | null>(null);
  const lastTapRef = useRef(0);

  const currentRouteId = activeRoute?.id ?? '';
  const retryCount = retryState.routeId === currentRouteId ? retryState.count : 0;
  const mergedChannels = getMergedChannels();
  const currentMerged = useMemo(() => mergedChannels.find((m) => m.key === activeChannelKey) ?? null, [mergedChannels, activeChannelKey]);
  const routeIdx = useMemo(() => (currentMerged && activeRoute ? Math.max(0, currentMerged.routes.findIndex((r) => r.id === activeRoute.id)) : 0), [currentMerged, activeRoute]);
  const drawerItems = useMemo(() => {
    const q = drawerQuery.trim().toLowerCase();
    return q ? mergedChannels.filter((m) => m.searchKey.includes(q)) : mergedChannels;
  }, [mergedChannels, drawerQuery]);
  const drawerActiveIdx = useMemo(() => drawerItems.findIndex((m) => m.key === activeChannelKey), [drawerItems, activeChannelKey]);

  const scheduleOsdHide = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setOsdVisible(false), playerSettings.osdTimeoutSec * 1000);
  }, [playerSettings.osdTimeoutSec]);

  const bumpOsd = useCallback(() => { setOsdVisible(true); scheduleOsdHide(); }, [scheduleOsdHide]);

  useEffect(() => {
    setImmersiveMode(isFullscreenPlayer);
    let wl: { release?: () => Promise<void> } | null = null;
    if (isFullscreenPlayer) {
      scheduleOsdHide();
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
      nav.wakeLock?.request('screen').then((s) => { wl = s; }).catch(() => {});
    } else if (oriRef.current !== 'auto') { oriRef.current = 'auto'; setDeviceOrientation('auto'); }
    return () => { if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current); void wl?.release?.().catch(() => {}); };
  }, [isFullscreenPlayer, activePlayUrl, scheduleOsdHide]);

  useEffect(() => () => { setImmersiveMode(false); setDeviceOrientation('auto'); }, []);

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
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const doCycleRoute = useCallback((step: 1 | -1 = 1) => {
    const next = cycleRoute(step);
    if (next && currentMerged) {
      const idx = currentMerged.routes.findIndex((r) => r.id === next.id) + 1;
      setToast(`已切源 ${idx}/${currentMerged.routes.length}${next.quality ? ` · ${next.quality}` : ''}`);
    }
  }, [cycleRoute, currentMerged]);

  useEffect(() => {
    if (!isFullscreenPlayer) return;
    const onKey = (e: KeyboardEvent) => {
      if (castOpen || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowUp' || e.key === 'ChannelUp' || e.key === 'PageUp') { e.preventDefault(); zapChannel('prev'); bumpOsd(); }
      else if (e.key === 'ArrowDown' || e.key === 'ChannelDown' || e.key === 'PageDown') { e.preventDefault(); zapChannel('next'); bumpOsd(); }
      else if (e.key === 'ArrowLeft' && !drawerOpen) {
        e.preventDefault();
        if (currentMerged && currentMerged.routes.length > 1 && !osdVisible) doCycleRoute(-1);
        else setDrawerOpen(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (drawerOpen) setDrawerOpen(false);
        else if (currentMerged && currentMerged.routes.length > 1) doCycleRoute(1);
      } else if (e.key === 'Enter' && !osdVisible && !drawerOpen) { e.preventDefault(); setDrawerOpen(true); bumpOsd(); }
      else if (e.key === ' ') { e.preventDefault(); setIsPlaying(!isPlaying); bumpOsd(); }
      else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); if (drawerOpen) setDrawerOpen(false); else setFullscreenPlayer(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreenPlayer, castOpen, drawerOpen, osdVisible, isPlaying, currentMerged, bumpOsd, doCycleRoute, zapChannel, setIsPlaying, setFullscreenPlayer]);

  if (!isFullscreenPlayer || !activeRoute || !activePlayUrl) return null;

  const toggleOrientation = () => {
    const isLand = window.innerWidth > window.innerHeight;
    const next: 'landscape' | 'portrait' = oriRef.current === 'landscape' || (oriRef.current === 'auto' && isLand) ? 'portrait' : 'landscape';
    oriRef.current = next;
    setDeviceOrientation(next);
    setToast(next === 'landscape' ? '已切换横屏全屏模式' : '已切换竖屏单手模式');
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (drawerOpen || castOpen || e.touches.length !== 1) return;
    const [t, r] = [e.touches[0], e.touches[0].clientX / Math.max(1, window.innerWidth)];
    const zone = r < 0.35 ? 'left' : r > 0.65 ? 'right' : 'mid';
    gestureRef.current = { y: t.clientY, zone, startVal: zone === 'left' ? brightness : playerSettings.volume, moved: false };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (!g || e.touches.length !== 1) return;
    const dy = g.y - e.touches[0].clientY;
    if (Math.abs(dy) < 18) return;
    g.moved = true;
    const delta = dy / 220;
    if (g.zone === 'left') {
      const nextB = Math.min(1, Math.max(0.45, g.startVal + delta));
      setBrightness(nextB);
      setToast(`画面亮度 ${Math.round(nextB * 100)}%`);
    } else if (g.zone === 'right') {
      const nextV = Math.min(1, Math.max(0, g.startVal + delta));
      updatePlayerSettings({ volume: nextV, muted: nextV === 0 });
      setToast(`音量 ${Math.round(nextV * 100)}%`);
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    const endY = e.changedTouches[0]?.clientY ?? g?.y ?? 0;
    if (g?.moved && g.zone === 'mid' && Math.abs(g.y - endY) > 54) {
      zapChannel(g.y - endY > 0 ? 'next' : 'prev');
      setToast(g.y - endY > 0 ? '下一频道' : '上一频道');
    }
  };

  const handleBackdropClick = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) { setIsPlaying(!isPlaying); bumpOsd(); }
    else if (drawerOpen) setDrawerOpen(false);
    else if (osdVisible) { if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current); setOsdVisible(false); }
    else bumpOsd();
    lastTapRef.current = now;
  };

  const shownProg = activeCatchupProgram ?? getCurrentProgram(activeRoute);
  const togglePip = async () => {
    try {
      const v = document.querySelector('video') as (HTMLVideoElement & { webkitPresentationMode?: string; webkitSupportsPresentationMode?: (m: string) => boolean; webkitSetPresentationMode?: (m: string) => void }) | null;
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (v?.requestPictureInPicture) await v.requestPictureInPicture();
      else if (v?.webkitSupportsPresentationMode?.('picture-in-picture')) v.webkitSetPresentationMode?.(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
      else setToast('当前环境不支持画中画');
    } catch { setToast('当前环境不支持画中画'); }
  };

  return (
    <div style={{ filter: brightness < 0.99 ? `brightness(${brightness})` : undefined }} className="fixed inset-0 z-50 bg-black text-white select-none" onMouseMove={(e) => { if (e.movementX || e.movementY) bumpOsd(); }} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onClick={handleBackdropClick}>
      <VideoSurface url={activePlayUrl} reloadKey={reloadKey} userAgent={activeRoute.userAgent || globalHeaders.userAgent || undefined} referrer={activeRoute.referrer} muted={playerSettings.muted} volume={playerSettings.volume} playbackSpeed={playerSettings.playbackSpeed} playing={isPlaying} onStatusChange={(st, msg) => { setStreamStatus(st); setErrorMsg(msg); }} onStats={setStats} className="h-full w-full" />
      {toast && <div className="pointer-events-none fixed top-12 left-1/2 z-50 -translate-x-1/2 rounded-full bg-blue-600/90 px-4 py-1.5 text-xs font-semibold shadow-xl">{toast}</div>}
      {streamStatus !== 'playing' && isPlaying && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45">
          <RefreshCw className="h-8 w-8 animate-spin text-blue-400" />
          <p className="mt-2 text-xs text-slate-200">{streamStatus === 'error' ? `${errorMsg || '连接异常'} · 自动重连 (${retryCount + 1}/${playerSettings.maxRetriesPerRoute})` : '正在缓冲直播流...'}</p>
        </div>
      )}
      {drawerOpen && (
        <div className="absolute inset-y-0 left-0 z-30 flex w-72 max-w-[82vw] flex-col border-r border-white/10 bg-[#0B0D12]/94 p-3 backdrop-blur-xl sm:w-80" onClick={(e) => e.stopPropagation()}>
          <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold text-slate-200">快速选台 ({drawerItems.length})</span><button onClick={() => setDrawerOpen(false)} className="rounded-lg p-1 hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button></div>
          <input value={drawerQuery} onChange={(e) => setDrawerQuery(e.target.value)} placeholder="筛选频道..." className="mb-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white focus:outline-none" />
          <VirtualList items={drawerItems} itemHeight={48} activeIndex={drawerActiveIdx} className="flex-1 pr-1" renderItem={(ch, idx) => (
            <button key={ch.key} onClick={() => playChannel(ch)} className={`flex h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-left text-xs ${ch.key === activeChannelKey ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-white/10'}`}>
              <span className="truncate font-medium">{playerSettings.showChannelNumbers ? `${idx + 1}. ` : ''}{ch.displayName}</span>
              <span className="ml-2 shrink-0 text-[10px] opacity-75">{ch.routes.length}路</span>
            </button>
          )} />
        </div>
      )}
      {osdVisible && (
        <div style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 10px)', paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)' }} className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/80 via-transparent to-black/85 px-3 sm:px-6">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center gap-1.5">
              <button onClick={() => setFullscreenPlayer(false)} className="flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-medium hover:bg-white/25"><Minimize2 className="h-3.5 w-3.5" /> 小窗</button>
              <button onClick={() => setDrawerOpen((v) => !v)} className="flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-medium hover:bg-white/25"><ListVideo className="h-3.5 w-3.5" /> 选台</button>
              <button onClick={toggleOrientation} className="flex items-center gap-1 rounded-xl bg-cyan-500/20 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/30"><Smartphone className="h-3.5 w-3.5" /> 横/竖屏</button>
              {activeCatchupProgram && currentMerged && <button onClick={() => playChannel(currentMerged, activeRoute)} className="flex items-center gap-1 rounded-xl bg-amber-500/25 px-2.5 py-1.5 text-xs text-amber-300"><History className="h-3.5 w-3.5" /> 回直播</button>}
            </div>
            <div className="flex items-center gap-1.5">
              {currentMerged && <button onClick={() => toggleFavorite(currentMerged.key)} className={`rounded-xl p-2 ${currentMerged.isFavorite ? 'bg-amber-500/25 text-amber-300' : 'bg-white/15 hover:bg-white/25'}`}><Star className="h-4 w-4" fill={currentMerged.isFavorite ? 'currentColor' : 'none'} /></button>}
              <button onClick={togglePip} className="rounded-xl bg-white/15 p-2 hover:bg-white/25"><PictureInPicture2 className="h-4 w-4" /></button>
              <button onClick={() => setCastOpen(true)} className="rounded-xl bg-white/15 p-2 hover:bg-white/25"><Cast className="h-4 w-4" /></button>
              {isDesktopTauriRuntime() && <button onClick={() => void launchMpvExternal({ url: activePlayUrl, title: currentMerged?.displayName ?? activeRoute.name, userAgent: activeRoute.userAgent || globalHeaders.userAgent || undefined, referrer: activeRoute.referrer }).then(() => setToast('已唤起外部播放器')).catch((e) => setToast(e instanceof Error ? e.message : '调用失败'))} className="hidden items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs hover:bg-white/25 md:flex"><ExternalLink className="h-3.5 w-3.5" /> MPV</button>}
              <button onClick={stopPlayback} className="rounded-xl bg-red-500/85 p-2 hover:bg-red-500"><X className="h-4 w-4" /></button>
            </div>
          </div>
          <div style={{ backgroundColor: `rgba(12, 15, 22, ${playerSettings.osdOpacity})` }} className="pointer-events-auto mx-auto w-full max-w-4xl rounded-3xl border border-white/15 p-3 backdrop-blur-xl sm:p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="truncate text-sm font-bold sm:text-lg">{currentMerged?.displayName ?? activeRoute.name}</h2>
                  <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] text-blue-300">{activeRoute.group}</span>
                  {stats.height && <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-300">{stats.height}p</span>}
                  {stats.bitrateKbps ? <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">{stats.bitrateKbps}kbps</span> : null}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-300">{shownProg ? `${formatTimeHM(shownProg.start)} - ${formatTimeHM(shownProg.end)} · ${shownProg.title}` : `来源：${activeRoute.sourceName}（左滑亮度 · 右滑音量 · 中滑换台）`}</p>
              </div>
              {currentMerged && currentMerged.routes.length > 1 && (
                <button onClick={() => doCycleRoute(1)} className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-blue-500">
                  <Layers className="h-3.5 w-3.5" /> 换源 ({routeIdx + 1}/{currentMerged.routes.length})
                </button>
              )}
            </div>
            {currentMerged && currentMerged.routes.length > 1 && (
              <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
                {currentMerged.routes.map((r, i) => (
                  <button key={r.id} onClick={() => switchRoute(currentMerged.key, r)} className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-medium ${r.id === activeRoute.id ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}>
                    源{i + 1}{r.quality ? `·${r.quality}` : ''}{r.latencyMs ? ` (${r.latencyMs}ms)` : ''}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button onClick={() => zapChannel('prev')} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><ChevronUp className="h-4 w-4" /></button>
                <button onClick={() => setIsPlaying(!isPlaying)} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold hover:bg-blue-500">{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
                <button onClick={() => zapChannel('next')} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><ChevronDown className="h-4 w-4" /></button>
                <button onClick={() => setReloadKey((k) => k + 1)} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><RefreshCw className="h-4 w-4" /></button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })} className="rounded-xl bg-white/10 p-2 hover:bg-white/20">{playerSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
                <input type="range" min={0} max={1} step={0.05} value={playerSettings.muted ? 0 : playerSettings.volume} onChange={(e) => updatePlayerSettings({ volume: Number(e.target.value), muted: false })} className="hidden w-24 accent-blue-500 sm:block" />
                {([1, 1.25, 1.5] as const).map((spd) => <button key={spd} onClick={() => updatePlayerSettings({ playbackSpeed: spd })} className={`rounded-lg px-2 py-1 text-[11px] ${playerSettings.playbackSpeed === spd ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-300'}`}>{spd}x</button>)}
              </div>
            </div>
          </div>
        </div>
      )}
      <CastModal open={castOpen} onClose={() => setCastOpen(false)} route={activeRoute} streamUrl={activePlayUrl} />
    </div>
  );
};
