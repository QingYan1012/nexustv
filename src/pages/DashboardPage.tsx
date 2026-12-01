import React from 'react';
import {
  Activity,
  ArrowRight,
  Clock,
  Heart,
  Layers,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
  Tv,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatTimeHM } from '../utils/epgParser';

export const DashboardPage: React.FC = () => {
  const getMergedChannels = useAppStore((s) => s.getMergedChannels);
  const getCurrentProgram = useAppStore((s) => s.getCurrentProgram);
  const sources = useAppStore((s) => s.sources);
  const history = useAppStore((s) => s.history);
  const probing = useAppStore((s) => s.probing);
  const probeProgress = useAppStore((s) => s.probeProgress);
  const runHealthProbe = useAppStore((s) => s.runHealthProbe);
  const getEnabledChannels = useAppStore((s) => s.getEnabledChannels);
  const playChannel = useAppStore((s) => s.playChannel);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const merged = getMergedChannels();
  const enabledChannels = getEnabledChannels();
  const probedChannels = enabledChannels.filter((c) => c.health !== 'unknown');
  const healthyCount = enabledChannels.filter(
    (c) => c.health === 'healthy' || c.health === 'degraded',
  ).length;
  const offlineCount = enabledChannels.filter((c) => c.health === 'offline').length;
  const healthPct =
    probedChannels.length > 0
      ? Math.round((healthyCount / probedChannels.length) * 100)
      : null;

  const favorites = merged.filter((m) => m.isFavorite);
  const heroChannel = favorites[0] ?? merged[0];
  const heroProgram = heroChannel ? getCurrentProgram(heroChannel.primary) : undefined;

  const enabledSources = sources.filter((s) => s.enabled);
  const totalRoutes = merged.reduce((acc, m) => acc + m.routes.length, 0);

  const heroProgress = heroProgram
    ? Math.min(
        100,
        Math.max(0, ((Date.now() - heroProgram.start) / (heroProgram.end - heroProgram.start)) * 100),
      )
    : 42;

  return (
    <div className="mx-auto max-w-[1440px] space-y-7 p-4 md:p-6">
      {/* 1. Cinema Hero Spotlight (APTV + StreamTV) */}
      {heroChannel && (
        <section className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-6 text-white shadow-xl md:p-8">
          {heroChannel.primary.previewImage && (
            <img
              src={heroChannel.primary.previewImage}
              alt={heroChannel.displayName}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0D12] via-[#0B0D12]/80 to-transparent" />

          <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-300 ring-1 ring-red-500/30">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                正在热播 · {heroChannel.group}
              </div>

              <h2 className="text-2xl font-bold tracking-tight md:text-4xl">
                {heroChannel.displayName}
              </h2>

              <p className="text-sm text-slate-300 md:text-base">
                {heroProgram
                  ? `${heroProgram.title}（${formatTimeHM(heroProgram.start)} – ${formatTimeHM(heroProgram.end)}）`
                  : '实时高清直播流 · 支持多路自动故障转移'}
              </p>

              {/* Live EPG progress bar */}
              <div className="max-w-md space-y-1.5 pt-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all"
                    style={{ width: `${heroProgress}%` }}
                  />
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span>{heroChannel.routes.length} 条可用线路</span>
                  {heroChannel.qualities.length > 0 && (
                    <span>清晰度: {heroChannel.qualities.join(' / ')}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => playChannel(heroChannel)}
                className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500"
              >
                <Play className="h-4 w-4 fill-current" /> 立即观看
              </button>
              <button
                onClick={() => toggleFavorite(heroChannel.key)}
                className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-medium text-white backdrop-blur transition hover:bg-white/20"
              >
                <Heart
                  className={`h-4 w-4 ${
                    heroChannel.isFavorite ? 'fill-red-500 text-red-500' : ''
                  }`}
                />
                {heroChannel.isFavorite ? '已收藏' : '加入收藏'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. Library & Source Health Overview (IPTVnator + StreamTV) */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>已启用订阅源</span>
            <Radio className="h-4 w-4 text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums">{enabledSources.length}</div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            共 {sources.length} 个已配置源
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>合并后频道</span>
            <Layers className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums">{merged.length}</div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            聚合 {totalRoutes} 条直播线路
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>我的收藏频道</span>
            <Heart className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums">{favorites.length}</div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">置顶同步至直播与 EPG</div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>线路健康度</span>
            <button
              onClick={() => void runHealthProbe(120)}
              title="立即重新检测源线路健康度"
              className="rounded-md p-1 text-emerald-400 hover:bg-emerald-500/15"
            >
              {probing ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Activity className="h-4 w-4" />
              )}
            </button>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400 tabular-nums">
            {healthPct !== null ? `${healthPct}%` : probing ? '测活中...' : '--'}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            {probing
              ? `正在检测 ${probeProgress.done}/${probeProgress.total} 路...`
              : probedChannels.length > 0
                ? `${healthyCount} 路可用 · ${offlineCount} 路失效`
                : '等待启动检测'}
          </div>
        </div>
      </section>

      {/* 3. Continue Watching (IPTVnator) */}
      {history.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <Clock className="h-4 w-4 text-blue-400" /> 最近观看
            </h3>
            <button
              onClick={() => setActiveTab('live')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:underline"
            >
              全部频道 <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-2">
            {history.slice(0, 8).map((item) => {
              const target = merged.find((m) => m.key === item.channelKey);
              if (!target) return null;
              return (
                <button
                  key={item.channelKey}
                  onClick={() => playChannel(target)}
                  className="group w-52 shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-blue-500/40 hover:bg-[var(--bg-elevated)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-400">
                      {item.group}
                    </span>
                    <Play className="h-3.5 w-3.5 text-[var(--text-muted)] transition group-hover:text-blue-400" />
                  </div>
                  <div className="mt-2.5 truncate text-sm font-semibold">{target.displayName}</div>
                  <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                    {item.programTitle || '点击继续播放'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. APTV-Style Favorite Live Preview Wall */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Sparkles className="h-4 w-4 text-cyan-400" /> 收藏频道实时墙
          </h3>
          <button
            onClick={() => setActiveTab('live')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:underline"
          >
            管理频道 <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(favorites.length > 0 ? favorites : merged.slice(0, 8)).map((ch) => {
            const prog = getCurrentProgram(ch.primary);
            const pct = prog
              ? Math.min(100, Math.max(5, ((Date.now() - prog.start) / (prog.end - prog.start)) * 100))
              : 35;
            return (
              <div
                key={ch.key}
                onClick={() => playChannel(ch)}
                className="group cursor-pointer overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition hover:-translate-y-0.5 hover:border-blue-500/40 hover:shadow-lg"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                  {ch.primary.previewImage ? (
                    <img
                      src={ch.primary.previewImage}
                      alt={ch.displayName}
                      className="h-full w-full object-cover opacity-80 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950">
                      <Tv className="h-8 w-8 text-slate-600" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {ch.qualities[0] || 'LIVE'}
                  </div>
                  {ch.routes.length > 1 && (
                    <div className="absolute top-2.5 right-2.5 rounded-full bg-blue-600/85 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                      {ch.routes.length} 路
                    </div>
                  )}
                  <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between">
                    <span className="truncate text-sm font-semibold text-white">
                      {ch.displayName}
                    </span>
                    <span className="rounded-full bg-blue-600 p-1.5 text-white opacity-0 transition group-hover:opacity-100">
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </span>
                  </div>
                </div>

                <div className="space-y-2 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {prog ? prog.title : '高清直播中'}
                    </span>
                    {prog && (
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                        {formatTimeHM(prog.start)}
                      </span>
                    )}
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
