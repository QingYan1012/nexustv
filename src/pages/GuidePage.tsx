import React, { useEffect, useState } from 'react';
import { CalendarRange, History, Play, RefreshCw } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { VideoSurface } from '../components/VideoSurface';
import { VirtualList } from '../components/VirtualList';
import { useAppStore } from '../store/useAppStore';
import { formatTimeHM } from '../utils/epgParser';

const PX_PER_MIN = 4;
const WINDOW_HOURS = 6;
const TOTAL_WIDTH = WINDOW_HOURS * 60 * PX_PER_MIN;

export const GuidePage: React.FC = () => {
  const { epgPrograms, playerSettings, activePlayUrl, getMergedChannels, getProgramsForChannel, playChannel, oneClickRefreshEpg } =
    useAppStore(
      useShallow((s) => ({
        epgPrograms: s.epgPrograms, playerSettings: s.playerSettings, activePlayUrl: s.activePlayUrl,
        getMergedChannels: s.getMergedChannels, getProgramsForChannel: s.getProgramsForChannel,
        playChannel: s.playChannel, oneClickRefreshEpg: s.oneClickRefreshEpg,
        ch: s.channels, src: s.sources, fav: s.favorites, rules: s.cleanerRules,
      })),
    );

  const [now, setNow] = useState(() => Date.now());
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const merged = getMergedChannels();
  const selectedChannel = merged[selectedIdx] ?? merged[0];
  const windowStart = Math.floor(now / 3600_000) * 3600_000 - 2 * 3600_000;
  const windowEnd = windowStart + WINDOW_HOURS * 3600_000;
  const nowPx = Math.round(Math.max(0, Math.min(WINDOW_HOURS * 60, (now - windowStart) / 60_000)) * PX_PER_MIN);
  const hourTicks = Array.from({ length: WINDOW_HOURS }, (_, i) => windowStart + i * 3600_000);

  const handleSync = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      setSyncMsg(`已更新 ${await oneClickRefreshEpg()} 条节目预告`);
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : '同步失败');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 [--guide-col-w:112px] sm:[--guide-col-w:176px]">
      {playerSettings.showGuidePreview && selectedChannel && (
        <div className="glass-panel grid gap-4 rounded-3xl p-4 md:grid-cols-[280px_1fr]">
          <div className="aspect-video overflow-hidden rounded-2xl bg-black">
            {!activePlayUrl ? <VideoSurface url={selectedChannel.primary.url} muted playing className="h-full w-full" /> : <div className="flex h-full items-center justify-center text-xs text-slate-400">主播放器运行中</div>}
          </div>
          <div className="flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold sm:text-lg">{selectedChannel.displayName}</h2>
                <button onClick={handleSync} disabled={syncing} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600/15 px-3 py-1.5 text-xs font-medium text-blue-400 hover:bg-blue-600/25">
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? '同步 EPG...' : '一键更新节目单'}
                </button>
              </div>
              {syncMsg && <p className="mt-1 text-xs text-emerald-400">{syncMsg}</p>}
              <p className="mt-1 text-xs text-[var(--text-secondary)]">共加载 {epgPrograms.length} 条节目单 · 点击历史档期支持 TiviMate 时移回看</p>
            </div>
            <div>
              <button onClick={() => playChannel(selectedChannel)} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500">
                <Play className="h-3.5 w-3.5" fill="currentColor" /> 全屏观看该频道
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="glass-panel overflow-x-auto rounded-3xl">
        <div className="relative" style={{ minWidth: `calc(var(--guide-col-w) + ${TOTAL_WIDTH}px)` }}>
          <div className="sticky top-0 z-20 flex h-10 items-center border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
            <div className="sticky left-0 z-30 flex h-full w-28 shrink-0 items-center gap-1.5 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-semibold sm:w-44">
              <CalendarRange className="h-3.5 w-3.5 text-blue-400" /> 频道列表
            </div>
            <div className="relative flex h-full" style={{ width: TOTAL_WIDTH }}>
              {hourTicks.map((ts) => (
                <div key={ts} style={{ width: 60 * PX_PER_MIN }} className="border-r border-[var(--border-subtle)] px-2 leading-10 text-[var(--text-muted)] tabular-nums">{formatTimeHM(ts)}</div>
              ))}
            </div>
          </div>
          <div style={{ left: `calc(var(--guide-col-w) + ${nowPx}px)` }} className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-red-500/85" />
          <VirtualList
            items={merged} itemHeight={58} className="h-[56vh]"
            renderItem={(ch, idx) => {
              const progs = getProgramsForChannel(ch.primary).filter((p) => p.end > windowStart && p.start < windowEnd);
              return (
                <div key={ch.key} onClick={() => setSelectedIdx(idx)} className={`flex h-[58px] items-center border-b border-[var(--border-subtle)] ${idx === selectedIdx ? 'bg-blue-600/10' : ''}`}>
                  <button onClick={() => playChannel(ch)} className="sticky left-0 z-20 flex h-full w-28 shrink-0 items-center border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-left text-xs font-semibold hover:text-blue-400 sm:w-44">
                    <span className="truncate">{ch.displayName}</span>
                  </button>
                  <div className="relative h-full" style={{ width: TOTAL_WIDTH }}>
                    {progs.length === 0 ? (
                      <div className="flex h-full items-center px-4 text-[11px] text-[var(--text-muted)]">暂无当前时段节目信息</div>
                    ) : (
                      progs.map((p) => {
                        const s = Math.max(windowStart, p.start), e = Math.min(windowEnd, p.end);
                        const left = ((s - windowStart) / 60_000) * PX_PER_MIN;
                        const width = Math.max(36, ((e - s) / 60_000) * PX_PER_MIN - 2);
                        const isLive = p.start <= now && p.end > now;
                        const canCatchup = Boolean(ch.primary.catchup && p.end < now);
                        return (
                          <button
                            key={p.id} style={{ left, width }}
                            onClick={(ev) => { ev.stopPropagation(); if (canCatchup) playChannel(ch, ch.primary, p); else playChannel(ch); }}
                            className={`absolute top-1.5 bottom-1.5 overflow-hidden rounded-xl border px-2 text-left text-[11px] transition ${isLive ? 'border-blue-500/60 bg-blue-600/20 font-semibold text-blue-300' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/40'}`}
                          >
                            <div className="flex items-center gap-1 truncate">{canCatchup && <History className="h-3 w-3 shrink-0 text-amber-400" />}<span className="truncate">{p.title}</span></div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            }}
          />
        </div>
      </div>
    </div>
  );
};
