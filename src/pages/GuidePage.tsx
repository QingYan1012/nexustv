import React, { useMemo, useState } from 'react';
import { CalendarClock, Play, RefreshCw, RotateCcw, Tv } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { EpgProgram, MergedChannel } from '../types/iptv';
import { formatTimeHM } from '../utils/epgParser';
import { VideoSurface } from '../components/VideoSurface';

const PIXELS_PER_HOUR = 240;

export const GuidePage: React.FC = () => {
  const getMergedChannels = useAppStore((s) => s.getMergedChannels);
  const getProgramsForChannel = useAppStore((s) => s.getProgramsForChannel);
  const playerSettings = useAppStore((s) => s.playerSettings);
  const playChannel = useAppStore((s) => s.playChannel);
  const activeRoute = useAppStore((s) => s.activeRoute);
  const oneClickRefreshEpg = useAppStore((s) => s.oneClickRefreshEpg);

  const [epgSyncing, setEpgSyncing] = useState(false);
  const [epgStatus, setEpgStatus] = useState<string | null>(null);

  const channels = getMergedChannels();
  const [selected, setSelected] = useState<{
    channel: MergedChannel;
    program?: EpgProgram;
  } | null>(() => (channels[0] ? { channel: channels[0] } : null));

  const now = Date.now();
  const timelineStart = useMemo(() => {
    const d = new Date(now);
    d.setMinutes(0, 0, 0);
    return d.getTime() - 3 * 3600 * 1000;
  }, []);

  const totalHours = 8;
  const hourSlots = Array.from({ length: totalHours }, (_, i) => timelineStart + i * 3600 * 1000);
  const nowOffsetPx = ((now - timelineStart) / (3600 * 1000)) * PIXELS_PER_HOUR;

  const previewChannel = selected?.channel ?? channels[0];
  const selectedProg = selected?.program;

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden">
      {/* TiviMate Top Preview + Selected Program Synopsis */}
      {playerSettings.showGuidePreview && previewChannel && (
        <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 md:flex-row md:items-center md:px-6">
          <div className="w-full shrink-0 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black md:w-72">
            <div className="relative aspect-video">
              <VideoSurface url={activeRoute?.url ?? previewChannel.primary.url} muted playing />
              <div className="absolute top-2 left-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                {previewChannel.displayName}
              </div>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-400">
                {previewChannel.group}
              </span>
              {selectedProg && (
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatTimeHM(selectedProg.start)} – {formatTimeHM(selectedProg.end)}
                </span>
              )}
              {selectedProg?.hasCatchup && (
                <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 px-2 py-0.5 text-xs font-medium text-cyan-400">
                  <RotateCcw className="h-3 w-3" /> 支持 7 天回看
                </span>
              )}
            </div>

            <h2 className="truncate text-lg font-bold">
              {selectedProg ? selectedProg.title : previewChannel.displayName}
            </h2>
            <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
              {selectedProg?.description ||
                '点击下方任意节目块查看详情；已结束且标有 ↺ 的节目支持 TiviMate 风格一键回看。'}
            </p>

            <div className="pt-1">
              <button
                onClick={() =>
                  playChannel(
                    previewChannel,
                    previewChannel.primary,
                    selectedProg?.hasCatchup ? selectedProg : undefined,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {selectedProg?.hasCatchup ? '立即回看此节目' : '全屏观看直播'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TiviMate Horizontal Timeline Grid */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
          <CalendarClock className="h-4 w-4 text-blue-400" />
          XMLTV 横向时间轴指南（支持 7 天回看）
        </span>
        <div className="flex items-center gap-3">
          {epgStatus && <span className="text-[11px] text-cyan-400">{epgStatus}</span>}
          <button
            disabled={epgSyncing}
            onClick={async () => {
              setEpgSyncing(true);
              setEpgStatus('正在一键拉取节目单...');
              try {
                const count = await oneClickRefreshEpg();
                setEpgStatus(`已更新 ${count} 条节目单`);
              } catch (err) {
                setEpgStatus(err instanceof Error ? err.message : '拉取失败');
              } finally {
                setEpgSyncing(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600/20 px-2.5 py-1 text-[11px] font-semibold text-blue-400 hover:bg-blue-600/30 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${epgSyncing ? 'animate-spin' : ''}`} />
            一键拉取节目单
          </button>
          <span className="text-[var(--text-muted)] tabular-nums">
            当前时间: {formatTimeHM(now)}
          </span>
        </div>
      </div>

      <div className="relative flex-1 overflow-auto">
        <div style={{ width: `${192 + totalHours * PIXELS_PER_HOUR}px` }} className="relative min-h-full">
          {/* Time Header */}
          <div className="sticky top-0 z-20 flex border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="sticky left-0 z-30 flex h-10 w-28 shrink-0 items-center border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-muted)] sm:w-44 sm:px-4">
              频道
            </div>
            <div className="relative flex h-10">
              {hourSlots.map((slot) => (
                <div
                  key={slot}
                  style={{ width: `${PIXELS_PER_HOUR}px` }}
                  className="flex shrink-0 items-center border-r border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-secondary)] tabular-nums"
                >
                  {formatTimeHM(slot)}
                </div>
              ))}
            </div>
          </div>

          {/* Live Red Time Line */}
          {nowOffsetPx > 0 && (
            <div
              style={{ left: `${192 + nowOffsetPx}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
            >
              <div className="h-2.5 w-2.5 -translate-x-[4px] rounded-full bg-red-500" />
            </div>
          )}

          {/* Channel Rows (capped at 80 for 60fps timeline scrolling) */}
          {channels.slice(0, 80).map((ch) => {
            const progs = getProgramsForChannel(ch.primary);
            return (
              <div
                key={ch.key}
                className="flex h-16 border-b border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]/40"
              >
                {/* Sticky Channel Column */}
                <button
                  onClick={() => setSelected({ channel: ch })}
                  onDoubleClick={() => playChannel(ch)}
                  className="sticky left-0 z-10 flex w-28 shrink-0 items-center gap-2 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-left sm:w-44 sm:gap-2.5 sm:px-3"
                >
                  <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[11px] font-bold text-blue-400 sm:flex">
                    <Tv className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{ch.displayName}</div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">{ch.group}</div>
                  </div>
                </button>

                {/* Program Blocks */}
                <div className="relative flex-1">
                  {progs.length === 0 ? (
                    <div className="flex h-full items-center px-4 text-xs text-[var(--text-muted)]">
                      暂无节目单信息
                    </div>
                  ) : (
                    progs.map((p) => {
                      const leftPx = ((p.start - timelineStart) / (3600 * 1000)) * PIXELS_PER_HOUR;
                      const widthPx = ((p.end - p.start) / (3600 * 1000)) * PIXELS_PER_HOUR;
                      if (leftPx + widthPx < 0 || leftPx > totalHours * PIXELS_PER_HOUR) return null;

                      const isLive = p.start <= now && p.end > now;
                      const isSel = selectedProg?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => setSelected({ channel: ch, program: p })}
                          onDoubleClick={() =>
                            playChannel(ch, ch.primary, p.hasCatchup ? p : undefined)
                          }
                          style={{
                            left: `${Math.max(0, leftPx)}px`,
                            width: `${Math.max(64, widthPx - 4)}px`,
                          }}
                          className={`absolute top-1.5 bottom-1.5 flex flex-col justify-center rounded-xl border px-2.5 text-left transition ${
                            isSel
                              ? 'border-blue-400 bg-blue-600/25'
                              : isLive
                                ? 'border-blue-500/40 bg-blue-500/15'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 hover:border-blue-500/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)] tabular-nums">
                            <span>{formatTimeHM(p.start)}</span>
                            {p.hasCatchup && <span className="text-cyan-400">↺</span>}
                            {isLive && <span className="font-bold text-red-400">LIVE</span>}
                          </div>
                          <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {p.title}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
