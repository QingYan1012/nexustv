import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Grid, History, Layers, List, Play, Search, Star } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { VideoSurface } from '../components/VideoSurface';
import { VirtualList } from '../components/VirtualList';
import { useAppStore } from '../store/useAppStore';
import { UI, type MergedChannel } from '../types/iptv';
import { formatTimeHM } from '../utils/epgParser';

export const LiveTvPage: React.FC = () => {
  const {
    favorites, hiddenGroups, liveViewMode, playerSettings, globalHeaders, activePlayUrl,
    getMergedChannels, getGroups, getCurrentProgram, getProgramsForChannel,
    playChannel, toggleFavorite, toggleGroupHidden, setLiveViewMode,
  } = useAppStore(
    useShallow((s) => ({
      favorites: s.favorites, hiddenGroups: s.hiddenGroups, liveViewMode: s.liveViewMode,
      playerSettings: s.playerSettings, globalHeaders: s.globalHeaders, activePlayUrl: s.activePlayUrl,
      getMergedChannels: s.getMergedChannels, getGroups: s.getGroups, getCurrentProgram: s.getCurrentProgram,
      getProgramsForChannel: s.getProgramsForChannel, playChannel: s.playChannel, toggleFavorite: s.toggleFavorite,
      toggleGroupHidden: s.toggleGroupHidden, setLiveViewMode: s.setLiveViewMode,
      ch: s.channels, src: s.sources, rules: s.cleanerRules,
    })),
  );

  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [query, setQuery] = useState('');
  const [manageGroups, setManageGroups] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [nowTs] = useState(() => Date.now());

  const merged = getMergedChannels();
  const groups = getGroups();
  const hiddenSet = useMemo(() => new Set(hiddenGroups), [hiddenGroups]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return merged.filter((m) => {
      if (hiddenSet.has(m.group) && selectedGroup !== m.group) return false;
      if (selectedGroup === 'FAV' && !m.isFavorite) return false;
      if (selectedGroup !== 'ALL' && selectedGroup !== 'FAV' && m.group !== selectedGroup) return false;
      return !q || m.searchKey.includes(q);
    });
  }, [merged, hiddenSet, selectedGroup, query]);

  const previewChannel = useMemo(() => filtered.find((m) => m.key === selectedKey) ?? filtered[0], [filtered, selectedKey]);
  const previewSchedule = useMemo(() => (previewChannel ? getProgramsForChannel(previewChannel.primary).slice(0, 12) : []), [previewChannel, getProgramsForChannel]);

  const gridRows = useMemo(() => {
    if (liveViewMode !== 'grid') return [];
    const rows: MergedChannel[][] = [];
    for (let i = 0; i < filtered.length; i += 2) rows.push(filtered.slice(i, i + 2));
    return rows;
  }, [filtered, liveViewMode]);

  const canPreviewVideo = playerSettings.enableLiveCardPreview && !activePlayUrl && Boolean(previewChannel);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`检索 ${filtered.length} 个聚合频道...`} className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pr-3 pl-9 text-xs focus:border-blue-500 focus:outline-none" />
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => setManageGroups((v) => !v)} className={`rounded-xl px-2.5 py-1.5 text-xs ${manageGroups ? 'bg-amber-500/20 text-amber-400' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>分组显隐</button>
          {([['merged', Layers, '聚合'], ['list', List, '列表'], ['grid', Grid, '网格']] as const).map(([mode, Icon, label]) => (
            <button key={mode} onClick={() => setLiveViewMode(mode)} className={`inline-flex items-center gap-1 ${UI.pill(liveViewMode === mode)}`}><Icon className="h-3.5 w-3.5" /> {label}</button>
          ))}
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button onClick={() => setSelectedGroup('ALL')} className={`shrink-0 ${UI.pill(selectedGroup === 'ALL')}`}>全部 ({merged.length})</button>
        <button onClick={() => setSelectedGroup('FAV')} className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium ${selectedGroup === 'FAV' ? 'bg-amber-500 text-slate-950' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>★ 收藏 ({favorites.length})</button>
        {groups.map((g) => {
          if (g.hidden && !manageGroups) return null;
          return (
            <div key={g.name} className="inline-flex shrink-0 items-center gap-1">
              <button onClick={() => setSelectedGroup(g.name)} className={`${UI.pill(selectedGroup === g.name)} ${g.hidden ? 'opacity-45' : ''}`}>{g.name} ({g.count})</button>
              {manageGroups && (
                <button onClick={() => toggleGroupHidden(g.name)} className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]">
                  {g.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="glass-panel overflow-hidden rounded-3xl p-2">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--text-muted)]">当前筛选条件下暂无频道</div>
          ) : liveViewMode === 'grid' ? (
            <VirtualList
              items={gridRows} itemHeight={96} className="h-[64vh] pr-1"
              renderItem={(row) => (
                <div key={row[0].key} className="grid h-[90px] grid-cols-1 gap-2 pb-2 sm:grid-cols-2">
                  {row.map((ch) => (
                    <div key={ch.key} onClick={() => setSelectedKey(ch.key)} onDoubleClick={() => playChannel(ch)} className={`flex cursor-pointer items-center justify-between rounded-2xl border px-3.5 py-2.5 ${previewChannel?.key === ch.key ? 'border-blue-500/60 bg-blue-600/10' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/30'}`}>
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-xs font-bold">{ch.displayName}</div>
                        <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{getCurrentProgram(ch.primary)?.title ?? `${ch.group} · ${ch.routes.length}路`}</div>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); playChannel(ch); }} className="rounded-xl bg-blue-600 p-2 text-white hover:bg-blue-500"><Play className="h-3.5 w-3.5" fill="currentColor" /></button>
                    </div>
                  ))}
                </div>
              )}
            />
          ) : (
            <VirtualList
              items={filtered} itemHeight={60} className="h-[64vh] pr-1"
              renderItem={(ch, idx) => {
                const prog = getCurrentProgram(ch.primary);
                const dot = ch.primary.health === 'healthy' ? 'bg-emerald-400' : ch.primary.health === 'degraded' ? 'bg-amber-400' : ch.primary.health === 'offline' ? 'bg-red-400' : 'bg-slate-500';
                return (
                  <div key={ch.key} onClick={() => setSelectedKey(ch.key)} onDoubleClick={() => playChannel(ch)} className={`flex h-[56px] cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 transition ${previewChannel?.key === ch.key ? 'bg-blue-600/15 ring-1 ring-blue-500/50' : 'hover:bg-[var(--bg-hover)]'}`}>
                    <div className="flex min-w-0 items-center gap-2.5">
                      {playerSettings.showChannelNumbers && <span className="w-7 shrink-0 text-right text-[11px] text-[var(--text-muted)] tabular-nums">{idx + 1}</span>}
                      <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold sm:text-sm">{ch.displayName}</span>
                          {liveViewMode === 'merged' && ch.routes.length > 1 && <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-400">{ch.routes.length}路</span>}
                          {ch.primary.quality && <span className="hidden rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-400 sm:inline">{ch.primary.quality}</span>}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-secondary)]">{prog ? `${formatTimeHM(prog.start)} ${prog.title}` : `${ch.group} · ${ch.primary.sourceName}`}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button onClick={(e) => { e.stopPropagation(); toggleFavorite(ch.key); }} className={`rounded-lg p-1.5 ${ch.isFavorite ? 'text-amber-400' : 'text-[var(--text-muted)] hover:text-amber-300'}`}><Star className="h-3.5 w-3.5" fill={ch.isFavorite ? 'currentColor' : 'none'} /></button>
                      <button onClick={(e) => { e.stopPropagation(); playChannel(ch); }} className="rounded-xl bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500">播放</button>
                    </div>
                  </div>
                );
              }}
            />
          )}
        </div>

        {previewChannel && (
          <div className="glass-panel flex flex-col gap-3 rounded-3xl p-4">
            <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
              {canPreviewVideo ? (
                <VideoSurface url={previewChannel.primary.url} userAgent={previewChannel.primary.userAgent || globalHeaders.userAgent || undefined} referrer={previewChannel.primary.referrer} muted playing className="h-full w-full" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">{activePlayUrl ? '小窗/全屏播放中，已暂停卡片预览' : '实时画面预览已关闭'}</div>
              )}
              <button onClick={() => playChannel(previewChannel)} className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg hover:bg-blue-500">
                <Play className="h-3.5 w-3.5" fill="currentColor" /> 全屏起播
              </button>
            </div>
            <div>
              <h3 className="text-sm font-bold">{previewChannel.displayName}</h3>
              <p className="text-[11px] text-[var(--text-muted)]">{previewChannel.group} · 聚合 {previewChannel.routes.length} 条源</p>
            </div>
            {previewChannel.routes.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {previewChannel.routes.map((r, i) => (
                  <button key={r.id} onClick={() => playChannel(previewChannel, r)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] hover:border-blue-500/50">
                    线路{i + 1}{r.quality ? ` · ${r.quality}` : ''}{r.latencyMs ? ` · ${r.latencyMs}ms` : ''}
                  </button>
                ))}
              </div>
            )}
            <div className="border-t border-[var(--border-subtle)] pt-2">
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">节目单与回看 (点击支持时移回看)</div>
              <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                {previewSchedule.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[var(--text-muted)]">暂无关联 EPG 节目单</p>
                ) : (
                  previewSchedule.map((p) => {
                    const isLive = p.start <= nowTs && p.end > nowTs;
                    const canCatchup = Boolean(previewChannel.primary.catchup && p.end < nowTs);
                    return (
                      <button key={p.id} onClick={() => (canCatchup ? playChannel(previewChannel, previewChannel.primary, p) : playChannel(previewChannel))} className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs ${isLive ? 'bg-blue-600/15 font-semibold text-blue-400' : 'hover:bg-[var(--bg-hover)]'}`}>
                        <span className="truncate">{formatTimeHM(p.start)} {p.title}</span>
                        {canCatchup && <span className="ml-2 inline-flex shrink-0 items-center gap-0.5 text-[10px] text-amber-400"><History className="h-3 w-3" /> 回看</span>}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
