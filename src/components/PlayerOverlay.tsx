import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Cast,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  Layers,
  Maximize,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatTimeHM } from '../utils/epgParser';
import { launchMpvExternal } from '../utils/tauriBridge';
import { CastModal } from './CastModal';
import { RemoteModal } from './RemoteModal';
import { VideoSurface } from './VideoSurface';

export const PlayerOverlay: React.FC = () => {
  const activeChannelKey = useAppStore((s) => s.activeChannelKey);
  const activeRoute = useAppStore((s) => s.activeRoute);
  const activeCatchupProgram = useAppStore((s) => s.activeCatchupProgram);
  const activePlayUrl = useAppStore((s) => s.activePlayUrl);
  const isFullscreenPlayer = useAppStore((s) => s.isFullscreenPlayer);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const playerSettings = useAppStore((s) => s.playerSettings);
  const globalHeaders = useAppStore((s) => s.globalHeaders);

  const getMergedChannels = useAppStore((s) => s.getMergedChannels);
  const getCurrentProgram = useAppStore((s) => s.getCurrentProgram);
  const getProgramsForChannel = useAppStore((s) => s.getProgramsForChannel);

  const setFullscreenPlayer = useAppStore((s) => s.setFullscreenPlayer);
  const setIsPlaying = useAppStore((s) => s.setIsPlaying);
  const playChannel = useAppStore((s) => s.playChannel);
  const switchRoute = useAppStore((s) => s.switchRoute);
  const autoFailoverRoute = useAppStore((s) => s.autoFailoverRoute);
  const zapChannel = useAppStore((s) => s.zapChannel);
  const updatePlayerSettings = useAppStore((s) => s.updatePlayerSettings);

  const [osdVisible, setOsdVisible] = useState(true);
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [rightPanel, setRightPanel] = useState<'none' | 'epg' | 'routes' | 'info'>('none');
  const [castOpen, setCastOpen] = useState(false);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [brightness, setBrightness] = useState(1.0);
  const [gestureHud, setGestureHud] = useState<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; side: 'left' | 'right'; val: number } | null>(null);
  const [streamStatus, setStreamStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [streamError, setStreamError] = useState<string | undefined>();
  const [stats, setStats] = useState<{ width?: number; height?: number; bitrateKbps?: number }>({});
  const [retryCount, setRetryCount] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [retryNotice, setRetryNotice] = useState<string | null>(null);

  const hideTimer = useRef<number | null>(null);
  const retryTimer = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Reset retry state whenever the active route changes
  useEffect(() => {
    setRetryCount(0);
    setReloadKey(0);
    setRetryNotice(null);
    if (retryTimer.current) {
      window.clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
  }, [activeRoute?.id, activePlayUrl]);

  // 3-10s timeout + max 3 retries on the same route before auto-failover
  useEffect(() => {
    if (!isFullscreenPlayer || !activePlayUrl) return;
    if (streamStatus === 'playing') {
      if (retryCount > 0) setRetryCount(0);
      setRetryNotice(null);
      return;
    }

    const delayMs = Math.max(3, Math.min(10, playerSettings.retryDelaySec || 5)) * 1000;
    const maxRetries = playerSettings.maxRetriesPerRoute || 3;

    retryTimer.current = window.setTimeout(() => {
      if (retryCount < maxRetries) {
        const nextAttempt = retryCount + 1;
        setRetryCount(nextAttempt);
        setReloadKey((k) => k + 1);
        setStreamStatus('loading');
        setRetryNotice(`线路连接超时/异常，正在第 ${nextAttempt}/${maxRetries} 次重试...`);
      } else {
        setRetryCount(0);
        const switched = autoFailoverRoute();
        setRetryNotice(
          switched
            ? `连续 ${maxRetries} 次重试失败，已自动切换至下一条备用线路`
            : `连续 ${maxRetries} 次重试失败，当前无更多备用线路`,
        );
      }
    }, delayMs);

    return () => {
      if (retryTimer.current) {
        window.clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    };
  }, [
    isFullscreenPlayer,
    activePlayUrl,
    streamStatus,
    retryCount,
    playerSettings.retryDelaySec,
    playerSettings.maxRetriesPerRoute,
  ]);

  const bumpOsd = () => {
    setOsdVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!leftDrawerOpen && rightPanel === 'none') {
        setOsdVisible(false);
      }
    }, playerSettings.osdTimeoutSec * 1000);
  };

  useEffect(() => {
    if (!isFullscreenPlayer) return;
    bumpOsd();

    const onKeyDown = (e: KeyboardEvent) => {
      bumpOsd();
      if (e.key === 'Escape') {
        if (leftDrawerOpen) setLeftDrawerOpen(false);
        else if (rightPanel !== 'none') setRightPanel('none');
        else setFullscreenPlayer(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying(!isPlaying);
      } else if (e.key === 'ArrowLeft') {
        setLeftDrawerOpen((v) => !v);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        zapChannel('prev');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        zapChannel('next');
      } else if (e.key.toLowerCase() === 'e') {
        setRightPanel((p) => (p === 'epg' ? 'none' : 'epg'));
      } else if (e.key.toLowerCase() === 's') {
        setRightPanel((p) => (p === 'routes' ? 'none' : 'routes'));
      } else if (e.key.toLowerCase() === 'i') {
        setRightPanel((p) => (p === 'info' ? 'none' : 'info'));
      } else if (e.key.toLowerCase() === 'm') {
        updatePlayerSettings({ muted: !playerSettings.muted });
      } else if (e.key.toLowerCase() === 'f') {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else containerRef.current?.requestFullscreen().catch(() => {});
      } else if (e.key === ']') {
        const speeds = [1.0, 1.25, 1.5, 2.0];
        const next = speeds[(speeds.indexOf(playerSettings.playbackSpeed) + 1) % speeds.length];
        updatePlayerSettings({ playbackSpeed: next });
      } else if (e.key === '[') {
        updatePlayerSettings({ playbackSpeed: 1.0 });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [
    isFullscreenPlayer,
    isPlaying,
    leftDrawerOpen,
    rightPanel,
    playerSettings.muted,
    playerSettings.playbackSpeed,
    playerSettings.osdTimeoutSec,
  ]);

  if (!isFullscreenPlayer || !activeRoute || !activePlayUrl) return null;

  const mergedChannels = getMergedChannels();
  const activeMerged = mergedChannels.find((m) => m.key === activeChannelKey);
  const currentProg = activeCatchupProgram ?? getCurrentProgram(activeRoute);
  const programs = getProgramsForChannel(activeRoute);

  return (
    <div
      ref={containerRef}
      onMouseMove={bumpOsd}
      onClick={bumpOsd}
      onDoubleClick={() => setIsPlaying(!isPlaying)}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (!t) return;
        const side = t.clientX < window.innerWidth / 2 ? 'left' : 'right';
        touchStartRef.current = {
          x: t.clientX,
          y: t.clientY,
          side,
          val: side === 'left' ? brightness : playerSettings.volume,
        };
      }}
      onTouchMove={(e) => {
        const start = touchStartRef.current;
        const t = e.touches[0];
        if (!start || !t) return;
        const deltaY = (start.y - t.clientY) / 220;
        if (start.side === 'left') {
          const nextB = Math.max(0.3, Math.min(1.2, start.val + deltaY));
          setBrightness(nextB);
          setGestureHud(`亮度 ${Math.round(nextB * 100)}%`);
        } else {
          const nextV = Math.max(0, Math.min(1, start.val + deltaY));
          updatePlayerSettings({ muted: false, volume: nextV });
          setGestureHud(`音量 ${Math.round(nextV * 100)}%`);
        }
      }}
      onTouchEnd={() => {
        touchStartRef.current = null;
        window.setTimeout(() => setGestureHud(null), 900);
      }}
      style={{ filter: `brightness(${brightness})` }}
      className="fixed inset-0 z-50 flex bg-black text-white select-none"
    >
      {gestureHud && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-40 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-black/75 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-md">
          {gestureHud}
        </div>
      )}
      {/* Video Layer */}
      <VideoSurface
        url={activePlayUrl}
        reloadKey={reloadKey}
        userAgent={activeRoute.userAgent || globalHeaders.userAgent || undefined}
        referrer={activeRoute.referrer}
        playing={isPlaying}
        muted={playerSettings.muted}
        volume={playerSettings.volume}
        playbackSpeed={playerSettings.playbackSpeed}
        onStats={setStats}
        onStatusChange={(st, msg) => {
          setStreamStatus(st);
          setStreamError(msg);
        }}
      />

      {retryNotice && (
        <div className="pointer-events-none absolute top-20 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-400/35 bg-black/75 px-4 py-1.5 text-xs font-medium text-amber-300 backdrop-blur-md">
          {retryNotice}
        </div>
      )}

      {/* Buffering / Error Indicator */}
      {streamStatus === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-2xl bg-black/65 px-5 py-3 text-xs font-medium backdrop-blur">
            正在缓冲高清流...
          </div>
        </div>
      )}
      {streamStatus === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60">
          <div className="rounded-2xl border border-red-500/40 bg-slate-950/90 p-5 text-center">
            <div className="text-sm font-semibold text-red-400">
              {streamError || '播放失败'}
            </div>
            <div className="mt-2 flex justify-center gap-2">
              <button
                onClick={() => autoFailoverRoute()}
                className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                切换下一条备用线路
              </button>
              <button
                onClick={() => setFullscreenPlayer(false)}
                className="rounded-xl bg-white/10 px-3 py-1.5 text-xs"
              >
                收起
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TiviMate Left Translucent Channel & EPG Drawer (ArrowLeft / Button) */}
      {leftDrawerOpen && (
        <aside
          style={{ backgroundColor: `rgba(11, 13, 18, ${playerSettings.osdOpacity})` }}
          className="absolute top-0 bottom-0 left-0 z-30 flex w-80 flex-col border-r border-white/10 backdrop-blur-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
            <span className="text-sm font-bold">快速换台</span>
            <button
              onClick={() => setLeftDrawerOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
            {mergedChannels.map((ch) => {
              const prog = getCurrentProgram(ch.primary);
              const isCurrent = ch.key === activeChannelKey;
              return (
                <button
                  key={ch.key}
                  onClick={() => playChannel(ch)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                    isCurrent ? 'bg-blue-600/35 ring-1 ring-blue-400/50' : 'hover:bg-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{ch.displayName}</div>
                    <div className="truncate text-[11px] text-slate-300/80">
                      {prog ? prog.title : ch.group}
                    </div>
                  </div>
                  {ch.routes.length > 1 && (
                    <span className="ml-2 shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px]">
                      {ch.routes.length}路
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {/* Right Side Panels: EPG (E) / Multi-Route (S) / Media Info (I) */}
      {rightPanel !== 'none' && (
        <aside
          style={{ backgroundColor: `rgba(11, 13, 18, ${playerSettings.osdOpacity})` }}
          className="absolute top-0 right-0 bottom-0 z-30 flex w-80 flex-col border-l border-white/10 backdrop-blur-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
            <span className="text-sm font-bold">
              {rightPanel === 'epg' && '节目单与 7 天回看'}
              {rightPanel === 'routes' && '切换备用线路'}
              {rightPanel === 'info' && '媒体流信息'}
            </span>
            <button
              onClick={() => setRightPanel('none')}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {rightPanel === 'epg' && (
              <div className="space-y-2">
                {programs.length === 0 ? (
                  <p className="text-xs text-slate-400">当前频道暂无 XMLTV 节目单</p>
                ) : (
                  programs.map((p) => {
                    const now = Date.now();
                    const isLive = p.start <= now && p.end > now;
                    return (
                      <button
                        key={p.id}
                        onClick={() =>
                          activeMerged &&
                          playChannel(activeMerged, activeRoute, p.hasCatchup ? p : undefined)
                        }
                        className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                          isLive
                            ? 'border-blue-400/50 bg-blue-500/20'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
                          <span>
                            {formatTimeHM(p.start)} - {formatTimeHM(p.end)}
                          </span>
                          {p.hasCatchup && (
                            <span className="inline-flex items-center gap-1 text-cyan-300">
                              <RotateCcw className="h-3 w-3" /> 回看
                            </span>
                          )}
                          {isLive && <span className="font-bold text-red-400">LIVE</span>}
                        </div>
                        <div className="mt-1 font-semibold">{p.title}</div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {rightPanel === 'routes' && activeMerged && (
              <div className="space-y-2">
                {activeMerged.routes.map((r, idx) => {
                  const active = r.id === activeRoute.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => switchRoute(activeMerged.key, r)}
                      className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                        active
                          ? 'border-blue-400 bg-blue-500/25'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>
                          线路 {idx + 1} · {r.quality || 'HD'}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            r.health === 'healthy' ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                      </div>
                      <div className="mt-1 truncate text-[11px] text-slate-300">{r.sourceName}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {rightPanel === 'info' && (
              <div className="space-y-2.5 text-xs tabular-nums">
                <div className="flex justify-between rounded-xl bg-white/5 p-3">
                  <span className="text-slate-400">频道名称</span>
                  <span className="font-semibold">{activeRoute.name}</span>
                </div>
                <div className="flex justify-between rounded-xl bg-white/5 p-3">
                  <span className="text-slate-400">视频分辨率</span>
                  <span className="font-semibold">
                    {stats.width && stats.height ? `${stats.width} × ${stats.height}` : '探测中'}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl bg-white/5 p-3">
                  <span className="text-slate-400">码率</span>
                  <span className="font-semibold">
                    {stats.bitrateKbps ? `${stats.bitrateKbps} kbps` : '自适应'}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl bg-white/5 p-3">
                  <span className="text-slate-400">当前倍速</span>
                  <span className="font-semibold">{playerSettings.playbackSpeed}x</span>
                </div>
                <div className="rounded-xl bg-white/5 p-3">
                  <div className="mb-1 text-slate-400">快捷键提示 (mpv-lazy)</div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>← 左键：频道浮层 | E：节目单 | S：换源</div>
                    <div>↑/↓：上下换台 | [/]：倍速 | F：全屏</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Top & Bottom Auto-Hiding OSD */}
      <div
        className={`pointer-events-none absolute inset-0 flex flex-col justify-between p-4 transition-opacity duration-300 md:p-6 ${
          osdVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Top Bar */}
        <div
          style={{ backgroundColor: `rgba(11, 13, 18, ${playerSettings.osdOpacity})` }}
          className="pointer-events-auto flex items-center justify-between rounded-2xl border border-white/10 px-4 py-2.5 backdrop-blur-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3">
            <button
              onClick={() => setFullscreenPlayer(false)}
              title="收起为迷你播放器 (Esc)"
              className="rounded-xl p-1.5 text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">{activeRoute.name}</span>
                {activeCatchupProgram ? (
                  <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                    回看中
                  </span>
                ) : (
                  <span className="rounded bg-red-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                    LIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300/80">
                {currentProg ? currentProg.title : activeRoute.sourceName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setLeftDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2 py-1.5 text-xs hover:bg-white/20"
            >
              <Tv className="h-3.5 w-3.5" /> <span className="hidden sm:inline">频道 (←)</span>
            </button>
            <button
              onClick={() => setRightPanel((p) => (p === 'epg' ? 'none' : 'epg'))}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2 py-1.5 text-xs hover:bg-white/20"
            >
              <Calendar className="h-3.5 w-3.5" /> <span className="hidden sm:inline">节目单 (E)</span>
            </button>
            <button
              onClick={() => setRightPanel((p) => (p === 'routes' ? 'none' : 'routes'))}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2 py-1.5 text-xs hover:bg-white/20"
            >
              <Layers className="h-3.5 w-3.5" /> <span className="hidden sm:inline">换源 (S)</span>
            </button>
            <button
              onClick={() => setRightPanel((p) => (p === 'info' ? 'none' : 'info'))}
              className="rounded-xl bg-white/10 p-1.5 hover:bg-white/20"
              title="媒体信息 (I)"
            >
              <Info className="h-4 w-4" />
            </button>
            <button
              onClick={() => setCastOpen(true)}
              className="rounded-xl bg-white/10 p-1.5 hover:bg-white/20"
              title="DLNA 投屏"
            >
              <Cast className="h-4 w-4" />
            </button>
            <button
              onClick={() => setRemoteOpen(true)}
              className="rounded-xl bg-white/10 p-1.5 hover:bg-white/20"
              title="手机扫码遥控"
            >
              <Smartphone className="h-4 w-4" />
            </button>
            <button
              onClick={() =>
                launchMpvExternal({
                  url: activePlayUrl,
                  title: activeRoute.name,
                  userAgent: activeRoute.userAgent || globalHeaders.userAgent || undefined,
                  referrer: activeRoute.referrer,
                }).catch((err) => alert(err.message))
              }
              className="rounded-xl bg-white/10 p-1.5 hover:bg-white/20"
              title="调用本机 libmpv 播放"
            >
              <ExternalLink className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Floating Control Island */}
        <div
          style={{ backgroundColor: `rgba(11, 13, 18, ${playerSettings.osdOpacity})` }}
          className="pointer-events-auto mx-auto flex w-full max-w-3xl items-center justify-between gap-4 rounded-2xl border border-white/10 px-4 py-3 backdrop-blur-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2">
            <button
              onClick={() => zapChannel('prev')}
              title="上一台 (↑)"
              className="rounded-xl p-2 hover:bg-white/10"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="rounded-xl bg-blue-600 p-2.5 text-white hover:bg-blue-500"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
            </button>
            <button
              onClick={() => zapChannel('next')}
              title="下一台 (↓)"
              className="rounded-xl p-2 hover:bg-white/10"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => updatePlayerSettings({ muted: !playerSettings.muted })}
              className="rounded-xl p-1.5 hover:bg-white/10"
            >
              {playerSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={playerSettings.muted ? 0 : Math.round(playerSettings.volume * 100)}
              onChange={(e) =>
                updatePlayerSettings({
                  muted: false,
                  volume: Number(e.target.value) / 100,
                })
              }
              className="w-24 accent-blue-500"
            />
            <button
              onClick={() => {
                const speeds = [1.0, 1.25, 1.5, 2.0];
                const next =
                  speeds[(speeds.indexOf(playerSettings.playbackSpeed) + 1) % speeds.length];
                updatePlayerSettings({ playbackSpeed: next });
              }}
              className="rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold tabular-nums hover:bg-white/20"
            >
              {playerSettings.playbackSpeed}x
            </button>
            <button
              onClick={() => setFullscreenPlayer(false)}
              title="收起为迷你播放器"
              className="rounded-xl p-1.5 hover:bg-white/10"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                else containerRef.current?.requestFullscreen().catch(() => {});
              }}
              title="系统全屏 (F)"
              className="rounded-xl p-1.5 hover:bg-white/10"
            >
              <Maximize className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <CastModal
        open={castOpen}
        onClose={() => setCastOpen(false)}
        route={activeRoute}
        streamUrl={activePlayUrl}
      />
      <RemoteModal open={remoteOpen} onClose={() => setRemoteOpen(false)} />
    </div>
  );
};
