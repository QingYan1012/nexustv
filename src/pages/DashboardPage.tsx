import React, { useMemo } from 'react';
import { Activity, Clock, Database, Flame, Play, Radio, RefreshCw, Sparkles, Star, Tv } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';

export const DashboardPage: React.FC = () => {
  const { favorites, history, probing, probeProgress, getMergedChannels, getEnabledChannels, getCurrentProgram, playChannel, runHealthProbe, setActiveTab } =
    useAppStore(
      useShallow((s) => ({
        favorites: s.favorites, history: s.history, probing: s.probing, probeProgress: s.probeProgress,
        getMergedChannels: s.getMergedChannels, getEnabledChannels: s.getEnabledChannels,
        getCurrentProgram: s.getCurrentProgram, playChannel: s.playChannel, runHealthProbe: s.runHealthProbe,
        setActiveTab: s.setActiveTab, ch: s.channels, src: s.sources, rules: s.cleanerRules,
      })),
    );

  const enabledRoutes = getEnabledChannels();
  const merged = getMergedChannels();
  const favChannels = useMemo(() => merged.filter((m) => m.isFavorite).slice(0, 8), [merged]);
  const healthyCount = useMemo(() => enabledRoutes.filter((r) => r.health === 'healthy').length, [enabledRoutes]);
  const spotlight = favChannels[0] ?? merged[0];
  const spotlightProg = spotlight ? getCurrentProgram(spotlight.primary) : undefined;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {spotlight && (
        <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-gradient-to-br from-slate-900 via-blue-950/85 to-slate-900 p-5 text-white shadow-xl sm:p-8">
          <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 px-3 py-1 text-xs font-medium text-blue-300">
                <Flame className="h-3.5 w-3.5" /> 智能多源聚合 · 极速秒开
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{spotlight.displayName}</h2>
              <p className="text-xs text-slate-300 sm:text-sm">
                {spotlightProg ? `正在热播：《${spotlightProg.title}》 — ${spotlightProg.description || spotlight.group}` : `${spotlight.group} · 已聚合 ${spotlight.routes.length} 条高可用线路`}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button onClick={() => playChannel(spotlight)} className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500 sm:text-sm">
                  <Play className="h-4 w-4" fill="currentColor" /> 立即播放
                </button>
                <button onClick={() => setActiveTab('official')} className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-semibold hover:bg-white/20 sm:text-sm">
                  <Radio className="h-4 w-4 text-cyan-300" /> 央视频官方直连
                </button>
                <button onClick={() => setActiveTab('sources')} className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-semibold hover:bg-white/20 sm:text-sm">
                  <Database className="h-4 w-4 text-emerald-300" /> 管理订阅源
                </button>
              </div>
            </div>
            <button onClick={() => void runHealthProbe(120)} disabled={probing} className="inline-flex items-center gap-1.5 self-start rounded-2xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs font-medium hover:bg-black/55 disabled:opacity-50 md:self-end">
              <RefreshCw className={`h-3.5 w-3.5 ${probing ? 'animate-spin text-blue-400' : 'text-emerald-400'}`} />
              {probing ? `并发测活 (${probeProgress.done}/${probeProgress.total})` : '一键并发测活'}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: '聚合频道数', val: merged.length, sub: '自动归并同名台', icon: Tv, color: 'text-blue-400' },
          { label: '总备用线路', val: enabledRoutes.length, sub: '故障毫秒级切换', icon: Sparkles, color: 'text-cyan-400' },
          { label: '收藏置顶', val: favorites.length, sub: '优先排布展示', icon: Star, color: 'text-amber-400' },
          { label: '健康在线源', val: healthyCount, sub: '2-Hop 媒体段核验', icon: Activity, color: 'text-emerald-400' },
        ].map(({ label, val, sub, icon: Icon, color }) => (
          <div key={label} className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between"><span className="text-xs text-[var(--text-secondary)]">{label}</span><Icon className={`h-4 w-4 ${color}`} /></div>
            <div className="mt-2 text-2xl font-extrabold tabular-nums">{val}</div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{sub}</div>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold"><Star className="h-4 w-4 text-amber-400" /> 精选收藏频道</h3>
          <button onClick={() => setActiveTab('live')} className="text-xs text-blue-400 hover:underline">全部频道 →</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(favChannels.length > 0 ? favChannels : merged.slice(0, 8)).map((ch) => {
            const prog = getCurrentProgram(ch.primary);
            return (
              <button key={ch.key} onClick={() => playChannel(ch)} className="glass-panel group flex flex-col justify-between rounded-2xl p-3.5 text-left transition hover:border-blue-500/50">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold group-hover:text-blue-400">{ch.displayName}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{ch.group} · {ch.routes.length} 路</div>
                  </div>
                  {ch.primary.quality && <span className="shrink-0 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-400">{ch.primary.quality}</span>}
                </div>
                <div className="mt-3 truncate text-xs text-[var(--text-secondary)]">
                  {prog ? `直播：${prog.title}` : `延迟：${ch.primary.latencyMs ? `${ch.primary.latencyMs}ms` : '就绪'}`}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {history.length > 0 && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold"><Clock className="h-4 w-4 text-cyan-400" /> 最近观看记录</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {history.slice(0, 8).map((item) => {
              const target = merged.find((m) => m.key === item.channelKey);
              return (
                <button key={item.channelKey} onClick={() => target && playChannel(target)} disabled={!target} className="glass-panel flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left hover:border-blue-500/40 disabled:opacity-50">
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-xs font-bold">{item.channelName}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">{item.programTitle || item.group}</div>
                  </div>
                  <Play className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
