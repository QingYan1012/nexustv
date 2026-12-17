import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cast, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, ExternalLink, Grid2x2, History, Layers, ListVideo, Minimize2, Pause, PictureInPicture2, Play, Radio, RefreshCw, Smartphone, Sparkles, Star, Volume2, VolumeX, X } from 'lucide-react';
import { findOfficialChannel } from '../data/officialLive';
import { useAppStore } from '../store/useAppStore';
import type { FsrFilterMode } from '../types/iptv';
import { isAudioCompanion } from '../utils/channelMerge';
import { formatTimeHM } from '../utils/epgParser';
import { isDesktopTauriRuntime, launchMpvExternal, setDeviceOrientation, setImmersiveMode } from '../utils/tauriBridge';
import { CastModal, ChannelLogo } from './Overlays';
import { VideoSurface } from './VideoSurface';
import { VirtualList } from './VirtualList';
const FSR_CYCLE: FsrFilterMode[] = ['off', 'fsr', 'deinterlace'];
const FSR_LABELS: Record<FsrFilterMode, string> = { off: '原画', fsr: 'FSR超分', deinterlace: '去隔行+超分' };
export const PlayerOverlay: React.FC = () => {
  const { activeChannelKey, activeRoute, activeCatchupProgram, activePlayUrl, isFullscreenPlayer, isPlaying, probing, playerSettings, globalHeaders, activeRecordingId, getMergedChannels, getCurrentProgram, playChannel, switchRoute, cycleRoute, autoFailoverRoute, probeChannelRoutes, openOfficialChannel, setFullscreenPlayer, setIsPlaying, stopPlayback, zapChannel, toggleFavorite, toggleInstantRecording, updatePlayerSettings } = useAppStore();
  const [osdVisible, setOsdVisible] = useState(true); const [drawerOpen, setDrawerOpen] = useState(false); const [routePanel, setRoutePanel] = useState(true);
  const [drawerQuery, setDrawerQuery] = useState(''); const [castOpen, setCastOpen] = useState(false); const [reloadKey, setReloadKey] = useState(0);
  const [brightness, setBrightness] = useState(1); const [multiCount, setMultiCount] = useState<1 | 2 | 4>(1); const [audioSlot, setAudioSlot] = useState(0);
  const [slotOffsets, setSlotOffsets] = useState<[number, number, number, number]>([0, 1, 2, 3]);
  const [retryState, setRetryState] = useState<{ routeId: string; count: number }>({ routeId: '', count: 0 });
  const [streamStatus, setStreamStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | undefined>(); const [toast, setToast] = useState<string | null>(null);
  const [stats, setStats] = useState<{ width?: number; height?: number; bitrateKbps?: number }>({});
  const [hideTimerRef, panelHoverRef, routeListRef] = [useRef<number | null>(null), useRef(false), useRef<HTMLDivElement | null>(null)];
  const routeDragRef = useRef({ down: false, startY: 0, startTop: 0, moved: false });
  const [oriRef, lastTapRef] = [useRef<'auto' | 'landscape' | 'portrait'>('auto'), useRef(0)];
  const gestureRef = useRef<{ y: number; zone: 'left' | 'mid' | 'right'; startVal: number; moved: boolean } | null>(null);
  const currentRouteId = activeRoute?.id ?? '';
  const retryCount = retryState.routeId === currentRouteId ? retryState.count : 0;
  const mergedChannels = getMergedChannels();
  const baseIdx = useMemo(() => Math.max(0, mergedChannels.findIndex((m) => m.key === activeChannelKey)), [mergedChannels, activeChannelKey]);
  const currentMerged = useMemo(() => mergedChannels.find((m) => m.key === activeChannelKey) ?? null, [mergedChannels, activeChannelKey]);
  const officialCh = useMemo(() => findOfficialChannel(currentMerged?.displayName ?? activeRoute?.name ?? ''), [currentMerged, activeRoute]);
  const routeIdx = useMemo(() => (currentMerged && activeRoute ? Math.max(0, currentMerged.routes.findIndex((r) => r.id === activeRoute.id)) : 0), [currentMerged, activeRoute]);
  const drawerItems = useMemo(() => { const q = drawerQuery.trim().toLowerCase(); return q ? mergedChannels.filter((m) => m.searchKey.includes(q)) : mergedChannels; }, [mergedChannels, drawerQuery]);
  const drawerActiveIdx = useMemo(() => drawerItems.findIndex((m) => m.key === activeChannelKey), [drawerItems, activeChannelKey]);
  const scheduleOsdHide = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => { if (panelHoverRef.current) scheduleOsdHide(); else setOsdVisible(false); }, playerSettings.osdTimeoutSec * 1000);
  }, [playerSettings.osdTimeoutSec]);
  const bumpOsd = useCallback(() => { setOsdVisible(true); scheduleOsdHide(); }, [scheduleOsdHide]);
  useEffect(() => {
    if (osdVisible && routePanel) routeListRef.current?.querySelector<HTMLElement>('[data-active-route="1"]')?.scrollIntoView({ block: 'nearest' });
  }, [osdVisible, routePanel, currentRouteId, activeChannelKey]);
  useEffect(() => {
    setImmersiveMode(isFullscreenPlayer);
    let wl: { release?: () => Promise<void> } | null = null;
    if (isFullscreenPlayer) {
      scheduleOsdHide();
      (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((s) => { wl = s; }).catch(() => {});
    } else if (oriRef.current !== 'auto') { oriRef.current = 'auto'; setDeviceOrientation('auto'); }
    return () => { if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current); void wl?.release?.().catch(() => {}); };
  }, [isFullscreenPlayer, activePlayUrl, scheduleOsdHide]);
  useEffect(() => () => { setImmersiveMode(false); setDeviceOrientation('auto'); }, []);
  useEffect(() => {
    if (!isFullscreenPlayer || !isPlaying || streamStatus === 'playing' || multiCount > 1) return;
    const timer = window.setTimeout(() => {
      if (retryCount + 1 < playerSettings.maxRetriesPerRoute) { setRetryState({ routeId: currentRouteId, count: retryCount + 1 }); setReloadKey((k) => k + 1); }
      else { setRetryState({ routeId: currentRouteId, count: 0 }); if (autoFailoverRoute()) setToast('当前线路超时，已无感切换备用源'); }
    }, Math.max(3, playerSettings.retryDelaySec) * 1000);
    return () => window.clearTimeout(timer);
  }, [isFullscreenPlayer, isPlaying, streamStatus, multiCount, retryCount, currentRouteId, playerSettings.retryDelaySec, playerSettings.maxRetriesPerRoute, autoFailoverRoute]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 2400); return () => window.clearTimeout(t); }, [toast]);
  const doCycleRoute = useCallback((step: 1 | -1 = 1) => {
    const next = cycleRoute(step);
    if (next && currentMerged) setToast(`已切源 ${currentMerged.routes.findIndex((r) => r.id === next.id) + 1}/${currentMerged.routes.length}${next.quality ? ` · ${next.quality}` : ''}`);
  }, [cycleRoute, currentMerged]);
  useEffect(() => {
    if (!isFullscreenPlayer) return;
    const onKey = (e: KeyboardEvent) => {
      if (castOpen || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowUp' || e.key === 'ChannelUp' || e.key === 'PageUp') { e.preventDefault(); zapChannel('prev'); bumpOsd(); }
      else if (e.key === 'ArrowDown' || e.key === 'ChannelDown' || e.key === 'PageDown') { e.preventDefault(); zapChannel('next'); bumpOsd(); }
      else if (e.key === 'ArrowLeft' && !drawerOpen) { e.preventDefault(); if (currentMerged && currentMerged.routes.length > 1 && !osdVisible) doCycleRoute(-1); else setDrawerOpen(true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (drawerOpen) setDrawerOpen(false); else if (currentMerged && currentMerged.routes.length > 1) doCycleRoute(1); }
      else if (e.key === 'Enter' && !osdVisible && !drawerOpen) { e.preventDefault(); setDrawerOpen(true); bumpOsd(); }
      else if (e.key === ' ') { e.preventDefault(); setIsPlaying(!isPlaying); bumpOsd(); }
      else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); if (drawerOpen) setDrawerOpen(false); else if (multiCount > 1) setMultiCount(1); else setFullscreenPlayer(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreenPlayer, castOpen, drawerOpen, osdVisible, isPlaying, multiCount, currentMerged, bumpOsd, doCycleRoute, zapChannel, setIsPlaying, setFullscreenPlayer]);
  if (!isFullscreenPlayer || !activeRoute || !activePlayUrl) return null;
  const fsrMode = playerSettings.fsrMode ?? 'off';
  const hasRouteRail = Boolean((currentMerged && currentMerged.routes.length > 1) || officialCh);
  const cycleFsr = () => { const next = FSR_CYCLE[(FSR_CYCLE.indexOf(fsrMode) + 1) % FSR_CYCLE.length]; updatePlayerSettings({ fsrMode: next }); setToast(`画质引擎：${FSR_LABELS[next]}`); };
  const cycleMultiView = () => { const next: 1 | 2 | 4 = multiCount === 1 ? 2 : multiCount === 2 ? 4 : 1; setMultiCount(next); setAudioSlot(0); setSlotOffsets([0, 1, 2, 3]); setToast(next === 1 ? '已返回单画面全屏' : `已开启 ${next} 画面同屏（点击画面切换音频焦点）`); };
  const shiftSlot = (slot: number, step: number) => { if (mergedChannels.length) setSlotOffsets((prev) => { const cp = [...prev] as [number, number, number, number]; cp[slot] = (cp[slot] + step + mergedChannels.length) % mergedChannels.length; return cp; }); };
  const toggleOrientation = () => {
    const next: 'landscape' | 'portrait' = oriRef.current === 'landscape' || (oriRef.current === 'auto' && window.innerWidth > window.innerHeight) ? 'portrait' : 'landscape';
    oriRef.current = next; setDeviceOrientation(next); setToast(next === 'landscape' ? '已切换横屏全屏模式' : '已切换竖屏单手模式');
  };
  const onRouteListMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !routeListRef.current) return;
    routeDragRef.current = { down: true, startY: e.clientY, startTop: routeListRef.current.scrollTop, moved: false };
    const onMove = (ev: MouseEvent) => { if (!routeDragRef.current.down || !routeListRef.current) return; const dy = ev.clientY - routeDragRef.current.startY; if (Math.abs(dy) > 5) routeDragRef.current.moved = true; routeListRef.current.scrollTop = routeDragRef.current.startTop - dy; bumpOsd(); };
    const onUp = () => { routeDragRef.current.down = false; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };
  const onTouchStart = (e: React.TouchEvent) => {
    if (drawerOpen || castOpen || multiCount > 1 || e.touches.length !== 1) return;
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
    if (g.zone === 'left') { const nextB = Math.min(1, Math.max(0.45, g.startVal + delta)); setBrightness(nextB); setToast(`画面亮度 ${Math.round(nextB * 100)}%`); }
    else if (g.zone === 'right') { const nextV = Math.min(1, Math.max(0, g.startVal + delta)); updatePlayerSettings({ volume: nextV, muted: nextV === 0 }); setToast(`音量 ${Math.round(nextV * 100)}%`); }
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const g = gestureRef.current; gestureRef.current = null;
    const endY = e.changedTouches[0]?.clientY ?? g?.y ?? 0;
    if (g?.moved && g.zone === 'mid' && Math.abs(g.y - endY) > 54) { zapChannel(g.y - endY > 0 ? 'next' : 'prev'); setToast(g.y - endY > 0 ? '下一频道' : '上一频道'); }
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
      {multiCount === 1 ? (
        <VideoSurface url={activePlayUrl} reloadKey={reloadKey} userAgent={activeRoute.userAgent || globalHeaders.userAgent || undefined} referrer={activeRoute.referrer} udpxyBase={playerSettings.udpxyBase} fsrMode={fsrMode} muted={playerSettings.muted} volume={playerSettings.volume} playbackSpeed={playerSettings.playbackSpeed} playing={isPlaying} onStatusChange={(st, msg) => { setStreamStatus(st); setErrorMsg(msg); }} onStats={setStats} className="h-full w-full" />
      ) : (
        <div className={`grid h-full w-full gap-1 bg-slate-950 p-1 ${multiCount === 4 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-1 sm:grid-cols-2'}`} onClick={(e) => e.stopPropagation()}>
          {Array.from({ length: multiCount }, (_, slot) => {
            const ch = slot === 0 ? (currentMerged ?? mergedChannels[0]) : mergedChannels[(baseIdx + slotOffsets[slot]) % Math.max(1, mergedChannels.length)];
            const rt = slot === 0 ? activeRoute : (ch?.primary ?? activeRoute);
            const focused = audioSlot === slot;
            return (
              <div key={slot} onClick={() => { setAudioSlot(slot); bumpOsd(); }} className={`relative overflow-hidden rounded-xl border ${focused ? 'border-blue-500 ring-1 ring-blue-500' : 'border-white/15'}`}>
                <VideoSurface url={slot === 0 ? activePlayUrl : rt.url} userAgent={rt.userAgent || globalHeaders.userAgent || undefined} referrer={rt.referrer} udpxyBase={playerSettings.udpxyBase} fsrMode={fsrMode} muted={!focused || playerSettings.muted} volume={playerSettings.volume} playing={isPlaying} className="h-full w-full" />
                <div className="absolute right-2 bottom-2 left-2 flex items-center justify-between rounded-xl bg-black/65 px-2.5 py-1 text-[11px] backdrop-blur-md">
                  <span className="truncate font-semibold">{focused ? '🔊 ' : '🔇 '}{ch?.displayName ?? rt.name}</span>
                  {slot > 0 && <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}><button onClick={() => shiftSlot(slot, -1)} className="rounded bg-white/15 px-1.5 py-0.5 hover:bg-white/30">上一台</button><button onClick={() => shiftSlot(slot, 1)} className="rounded bg-white/15 px-1.5 py-0.5 hover:bg-white/30">下一台</button></div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {toast && <div className="pointer-events-none fixed top-12 left-1/2 z-50 -translate-x-1/2 rounded-full bg-blue-600/90 px-4 py-1.5 text-xs font-semibold shadow-xl">{toast}</div>}
      {multiCount === 1 && streamStatus !== 'playing' && isPlaying && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45"><RefreshCw className="h-8 w-8 animate-spin text-blue-400" /><p className="mt-2 text-xs text-slate-200">{streamStatus === 'error' ? `${errorMsg || '连接异常'} · 自动重连 (${retryCount + 1}/${playerSettings.maxRetriesPerRoute})` : '正在缓冲直播流...'}</p></div>}
      {drawerOpen && (
        <div className="absolute inset-y-0 left-0 z-30 flex w-72 max-w-[82vw] flex-col border-r border-white/10 bg-[#0B0D12]/94 p-3 backdrop-blur-xl sm:w-80" onClick={(e) => e.stopPropagation()}>
          <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold text-slate-200">快速选台 ({drawerItems.length})</span><button onClick={() => setDrawerOpen(false)} className="rounded-lg p-1 hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button></div>
          <input value={drawerQuery} onChange={(e) => setDrawerQuery(e.target.value)} placeholder="筛选频道..." className="mb-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white focus:outline-none" />
          <VirtualList items={drawerItems} itemHeight={48} activeIndex={drawerActiveIdx} className="flex-1 pr-1" renderItem={(ch, idx) => (
            <button key={ch.key} onClick={() => playChannel(ch)} className={`flex h-[44px] w-full items-center justify-between rounded-xl px-2 text-left text-xs ${ch.key === activeChannelKey ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-white/10'}`}>
              <span className="flex min-w-0 items-center gap-2"><ChannelLogo name={ch.displayName} logos={ch.logoCandidates} size="sm" darkSurface /><span className="truncate font-medium">{playerSettings.showChannelNumbers ? `${idx + 1}. ` : ''}{ch.displayName}</span></span>
              <span className="ml-2 shrink-0 text-[10px] opacity-75">{ch.routes.length}路</span>
            </button>
          )} />
        </div>
      )}
      {osdVisible && hasRouteRail && routePanel && (
        <aside style={{ backgroundColor: `rgba(11, 13, 18, ${Math.min(0.94, playerSettings.osdOpacity + 0.12)})` }} className="pointer-events-auto absolute top-14 right-3 bottom-28 z-30 flex w-56 max-w-[74vw] flex-col rounded-3xl border border-white/15 p-2.5 shadow-2xl backdrop-blur-xl sm:top-16 sm:right-5 sm:bottom-32 sm:w-64" onMouseEnter={() => { panelHoverRef.current = true; }} onMouseLeave={() => { panelHoverRef.current = false; scheduleOsdHide(); }} onClick={(e) => e.stopPropagation()} onWheel={(e) => { e.stopPropagation(); bumpOsd(); }} onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => { e.stopPropagation(); bumpOsd(); }} onTouchEnd={(e) => e.stopPropagation()}>
          <div className="mb-2 flex items-center justify-between gap-1 px-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-100"><Layers className="h-3.5 w-3.5 text-blue-400" /> 路线 ({routeIdx + 1}/{currentMerged?.routes.length ?? 1})</span>
            <div className="flex items-center gap-1">
              {currentMerged && <button onClick={() => void probeChannelRoutes(currentMerged.key, false)} disabled={probing} className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/20 disabled:opacity-45" title="重测全部路线延迟">{probing ? '测速中' : '测速'}</button>}
              {currentMerged && currentMerged.routes.length > 1 && <button onClick={() => doCycleRoute(1)} className="rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-500">下一源</button>}
              <button onClick={() => { panelHoverRef.current = false; setRoutePanel(false); }} className="rounded-lg p-1 text-slate-300 hover:bg-white/10" title="收起路线面板"><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <div ref={routeListRef} onMouseDown={onRouteListMouseDown} onClickCapture={(e) => { if (routeDragRef.current.moved) { e.preventDefault(); e.stopPropagation(); routeDragRef.current.moved = false; } }} className="flex-1 cursor-grab space-y-1.5 overflow-y-auto overscroll-contain pr-1 touch-pan-y active:cursor-grabbing">
            {officialCh && <button onClick={() => openOfficialChannel(officialCh.pid, true)} className="flex w-full items-center justify-between rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-2 text-left text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"><span className="inline-flex items-center gap-1.5"><Radio className="h-3.5 w-3.5" /> 央视频官方直连</span><span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px]">官方</span></button>}
            {(currentMerged?.routes ?? [activeRoute]).map((r, i) => {
              const [isCur, isAud] = [r.id === activeRoute.id, isAudioCompanion(r.name, r.group, r.url)];
              const dot = r.health === 'healthy' ? 'bg-emerald-400' : r.health === 'degraded' ? 'bg-amber-400' : r.health === 'offline' ? 'bg-red-400' : 'bg-slate-400';
              return (
                <button key={r.id} data-active-route={isCur ? '1' : undefined} onClick={() => currentMerged && switchRoute(currentMerged.key, r)} className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-2.5 py-2 text-left text-xs transition ${isCur ? 'border-blue-400/70 bg-blue-600 text-white shadow-md shadow-blue-600/25' : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/15'}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${isCur ? 'bg-white' : dot}`} />
                      <span className="font-semibold">{r.sourceTier === 1 ? `★内网${i + 1}` : `源 ${i + 1}`}</span>
                      {isAud ? <span className={`rounded px-1.5 py-0.5 text-[10px] ${isCur ? 'bg-white/20 text-white' : 'bg-amber-500/20 text-amber-300'}`}>伴音</span> : r.quality && <span className={`rounded px-1.5 py-0.5 text-[10px] ${isCur ? 'bg-white/20 text-white' : 'bg-blue-500/20 text-blue-300'}`}>{r.quality}</span>}
                    </div>
                    <div className={`mt-0.5 truncate text-[10px] ${isCur ? 'text-blue-100' : 'text-slate-400'}`}>{/^(rtp|udp):\/\/|\/(rtp|udp)\//i.test(r.url) ? '组播专线 · ' : r.url.includes('[') ? 'IPv6 · ' : ''}{r.sourceName}</div>
                  </div>
                  <span className={`shrink-0 text-[11px] font-semibold tabular-nums ${isCur ? 'text-white' : r.latencyMs && r.latencyMs <= 600 ? 'text-emerald-300' : r.latencyMs ? 'text-amber-300' : 'text-slate-400'}`}>{r.latencyMs ? `${r.latencyMs}ms` : r.health === 'offline' ? '离线' : '待测'}</span>
                </button>
              );
            })}
          </div>
        </aside>
      )}
      {osdVisible && (
        <div style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 10px)', paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)' }} className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/80 via-transparent to-black/85 px-3 sm:px-6">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center gap-1.5">
              <button onClick={() => setFullscreenPlayer(false)} className="flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-medium hover:bg-white/25"><Minimize2 className="h-3.5 w-3.5" /> 小窗</button>
              <button onClick={() => setDrawerOpen((v) => !v)} className="flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-medium hover:bg-white/25"><ListVideo className="h-3.5 w-3.5" /> 选台</button>
              <button onClick={cycleMultiView} className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium ${multiCount > 1 ? 'bg-blue-600 text-white' : 'bg-white/15 hover:bg-white/25'}`}><Grid2x2 className="h-3.5 w-3.5" /> {multiCount === 1 ? '多画面' : `${multiCount}分屏`}</button>
              <button onClick={() => void toggleInstantRecording().then(setToast)} className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${activeRecordingId ? 'animate-pulse bg-red-600 text-white' : 'bg-white/15 hover:bg-white/25'}`}><Circle className="h-3 w-3" fill="currentColor" /> {activeRecordingId ? '录制中' : '录制'}</button>
              <button onClick={toggleOrientation} className="flex items-center gap-1 rounded-xl bg-cyan-500/20 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/30"><Smartphone className="h-3.5 w-3.5" /> 横/竖屏</button>
              {activeCatchupProgram && currentMerged && <button onClick={() => playChannel(currentMerged, activeRoute)} className="flex items-center gap-1 rounded-xl bg-amber-500/25 px-2.5 py-1.5 text-xs text-amber-300"><History className="h-3.5 w-3.5" /> 回直播</button>}
            </div>
            <div className="flex items-center gap-1.5">
              {hasRouteRail && <button onClick={() => setRoutePanel((v) => !v)} className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${routePanel ? 'bg-blue-600 text-white' : 'bg-white/15 hover:bg-white/25'}`}><Layers className="h-3.5 w-3.5" /> 路线 ({routeIdx + 1}/{currentMerged?.routes.length ?? 1})</button>}
              {currentMerged && <button onClick={() => toggleFavorite(currentMerged.key)} className={`rounded-xl p-2 ${currentMerged.isFavorite ? 'bg-amber-500/25 text-amber-300' : 'bg-white/15 hover:bg-white/25'}`}><Star className="h-4 w-4" fill={currentMerged.isFavorite ? 'currentColor' : 'none'} /></button>}
              <button onClick={togglePip} className="rounded-xl bg-white/15 p-2 hover:bg-white/25"><PictureInPicture2 className="h-4 w-4" /></button>
              <button onClick={() => setCastOpen(true)} className="rounded-xl bg-white/15 p-2 hover:bg-white/25"><Cast className="h-4 w-4" /></button>
              {isDesktopTauriRuntime() && <button onClick={() => void launchMpvExternal({ url: activePlayUrl, title: currentMerged?.displayName ?? activeRoute.name, userAgent: activeRoute.userAgent || globalHeaders.userAgent || undefined, referrer: activeRoute.referrer }).then(() => setToast('已唤起外部播放器')).catch((e) => setToast(e instanceof Error ? e.message : '调用失败'))} className="hidden items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs hover:bg-white/25 md:flex"><ExternalLink className="h-3.5 w-3.5" /> MPV</button>}
              <button onClick={stopPlayback} className="rounded-xl bg-red-500/85 p-2 hover:bg-red-500"><X className="h-4 w-4" /></button>
            </div>
          </div>
          <div style={{ backgroundColor: `rgba(12, 15, 22, ${playerSettings.osdOpacity})` }} className="pointer-events-auto mx-auto w-full max-w-4xl rounded-3xl border border-white/15 p-3 backdrop-blur-xl sm:p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <ChannelLogo name={currentMerged?.displayName ?? activeRoute.name} logos={currentMerged?.logoCandidates ?? (activeRoute.logo ? [activeRoute.logo] : undefined)} size="lg" darkSurface />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="truncate text-sm font-bold sm:text-lg">{currentMerged?.displayName ?? activeRoute.name}</h2>
                    {activeRoute.sourceTier === 1 && <span className="rounded bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-300">内网专网置顶</span>}
                    <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] text-blue-300">{activeRoute.group}</span>
                    {stats.height && <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-300">{stats.height}p</span>}
                    {stats.bitrateKbps ? <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">{stats.bitrateKbps}kbps</span> : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-300">{shownProg ? `${formatTimeHM(shownProg.start)} - ${formatTimeHM(shownProg.end)} · ${shownProg.title}` : `来源：${activeRoute.sourceName}`}</p>
                </div>
              </div>
              {hasRouteRail && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {currentMerged && currentMerged.routes.length > 1 && <button onClick={() => doCycleRoute(1)} className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-blue-500"><RefreshCw className="h-3.5 w-3.5" /> 换源</button>}
                  <button onClick={() => setRoutePanel((v) => !v)} className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${routePanel ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'}`}><Layers className="h-3.5 w-3.5" /> {routeIdx + 1}/{currentMerged?.routes.length ?? 1}</button>
                </div>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button onClick={() => zapChannel('prev')} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><ChevronUp className="h-4 w-4" /></button>
                <button onClick={() => setIsPlaying(!isPlaying)} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold hover:bg-blue-500">{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
                <button onClick={() => zapChannel('next')} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><ChevronDown className="h-4 w-4" /></button>
                <button onClick={() => setReloadKey((k) => k + 1)} className="rounded-xl bg-white/10 p-2 hover:bg-white/20"><RefreshCw className="h-4 w-4" /></button>
                <button onClick={cycleFsr} className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${fsrMode !== 'off' ? 'bg-emerald-500/25 text-emerald-300' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}><Sparkles className="h-3.5 w-3.5" /> {FSR_LABELS[fsrMode]}</button>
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
