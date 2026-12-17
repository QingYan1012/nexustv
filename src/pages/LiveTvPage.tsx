import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Grid, History, Layers, List, Play, Radio, RefreshCw, Search, Star } from 'lucide-react';
import { ChannelLogo, Modal, ScrollStrip } from '../components/Overlays';
import { VideoSurface } from '../components/VideoSurface';
import { VirtualList } from '../components/VirtualList';
import { findOfficialChannel } from '../data/officialLive';
import { useAppStore } from '../store/useAppStore';
import { UI, type MergedChannel } from '../types/iptv';
import { isAudioCompanion, isMergedAudioChannel } from '../utils/channelMerge';
import { formatTimeHM } from '../utils/epgParser';

export const LiveTvPage: React.FC = () => {
  const { favorites, hiddenGroups, liveViewMode, tvMode, playerSettings, globalHeaders, activeChannelKey, activeRoute, activePlayUrl, getMergedChannels, getGroups, getCurrentProgram, getProgramsForChannel, playChannel, switchRoute, probeChannelRoutes, toggleFavorite, toggleGroupHidden, setLiveViewMode, setActiveTab, openOfficialChannel } = useAppStore();
  const [selectedGroup, setSelectedGroup] = useState('ALL'); const [quickFilter, setQuickFilter] = useState<'all' | 'hd' | 'online'>('all');
  const [query, setQuery] = useState(''); const [manageGroups, setManageGroups] = useState(false); const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [prevState, setPrevState] = useState<{ key: string; idx: number }>({ key: '', idx: 0 }); const [sheetChannel, setSheetChannel] = useState<MergedChannel | null>(null);
  const [isSplitPane, setIsSplitPane] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1024 || (window.innerWidth > window.innerHeight && window.innerWidth >= 600) : true);
  const [nowTs] = useState(() => Date.now());
  useEffect(() => {
    const sync = () => setIsSplitPane(window.innerWidth >= 1024 || (window.innerWidth > window.innerHeight && window.innerWidth >= 600));
    window.addEventListener('resize', sync); return () => window.removeEventListener('resize', sync);
  }, []);
  const [merged, groups, hiddenSet] = [getMergedChannels(), getGroups(), useMemo(() => new Set(hiddenGroups), [hiddenGroups])];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return merged.filter((m) => {
      if (hiddenSet.has(m.group) && selectedGroup !== m.group) return false;
      if (selectedGroup === 'FAV' && !m.isFavorite) return false;
      if (selectedGroup !== 'ALL' && selectedGroup !== 'FAV' && m.group !== selectedGroup) return false;
      if (quickFilter === 'online' && m.primary.health === 'offline') return false;
      if (quickFilter === 'hd' && (isMergedAudioChannel(m) || (!m.qualities.some((x) => x === '4K' || x === '1080P' || x === 'HD') && (m.primary.bitrateKbps ?? 0) < 2500))) return false;
      return !q || m.searchKey.includes(q);
    });
  }, [merged, hiddenSet, selectedGroup, quickFilter, query]);

  const activeIdx = useMemo(() => filtered.findIndex((m) => m.key === (selectedKey ?? activeChannelKey)), [filtered, selectedKey, activeChannelKey]);
  const previewChannel = useMemo(() => filtered.find((m) => m.key === (selectedKey ?? activeChannelKey)) ?? filtered[0], [filtered, selectedKey, activeChannelKey]);
  const previewRoute = previewChannel ? (previewChannel.routes[prevState.key === previewChannel.key ? prevState.idx % previewChannel.routes.length : 0] ?? previewChannel.primary) : undefined;
  const detailTarget = sheetChannel ?? previewChannel;
  const detailSchedule = useMemo(() => (detailTarget ? getProgramsForChannel(detailTarget.primary).slice(0, 14) : []), [detailTarget, getProgramsForChannel]);
  const gridRows = useMemo(() => {
    if (liveViewMode !== 'grid') return [];
    const rows: MergedChannel[][] = [];
    for (let i = 0; i < filtered.length; i += 2) rows.push(filtered.slice(i, i + 2));
    return rows;
  }, [filtered, liveViewMode]);

  const handleRowActivate = (ch: MergedChannel) => { setSelectedKey(ch.key); void probeChannelRoutes(ch.key, false); if (!isSplitPane || tvMode) playChannel(ch); };
  const [canPreviewVideo, listHeightClass] = [isSplitPane && playerSettings.enableLiveCardPreview && !activePlayUrl && Boolean(previewChannel), isSplitPane ? 'h-[calc(100dvh-10.5rem)]' : 'h-[calc(100dvh-13rem)]'];
  const renderRouteButtons = (target: MergedChannel) => {
    const off = findOfficialChannel(target.displayName);
    return (
      <div className="max-h-44 overflow-y-auto overscroll-contain pr-1 touch-pan-y">
        <div className="flex flex-wrap gap-1.5">
          {off && <button onClick={() => { setSheetChannel(null); openOfficialChannel(off.pid); }} className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/25"><Radio className="h-3 w-3" /> 央视频直连</button>}
          {target.routes.map((r, i) => {
            const isCur = activeChannelKey === target.key && activeRoute?.id === r.id;
            return (
              <button key={r.id} onClick={() => { if (activeChannelKey === target.key) switchRoute(target.key, r); else playChannel(target, r); setSheetChannel(null); }} className={`rounded-xl border px-2.5 py-1 text-[11px] font-medium transition ${isCur ? 'border-blue-500 bg-blue-600 text-white' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/50'}`}>
                源{i + 1}{isAudioCompanion(r.name, r.group, r.url) ? '·伴音' : r.quality ? `·${r.quality}` : ''}{r.latencyMs ? `·${r.latencyMs}ms` : ''}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-2.5 sm:space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[180px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`搜索 ${filtered.length} 个频道 (支持台名/拼音)...`} className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-8 text-xs focus:border-blue-500 focus:outline-none sm:py-2" />
        </div>
        <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto">
          {([['all', '全部'], ['hd', '高清/4K'], ['online', '在线']] as const).map(([id, label]) => <button key={id} onClick={() => setQuickFilter(id)} className={`shrink-0 ${UI.pill(quickFilter === id)}`}>{label}</button>)}
          {([['merged', Layers, '聚合'], ['list', List, '列表'], ['grid', Grid, '网格']] as const).map(([mode, Icon, label]) => <button key={mode} onClick={() => setLiveViewMode(mode)} className={`inline-flex shrink-0 items-center gap-1 ${UI.pill(liveViewMode === mode)}`}><Icon className="h-3.5 w-3.5" /><span className="hidden sm:inline">{label}</span></button>)}
          <button onClick={() => setManageGroups((v) => !v)} className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs ${manageGroups ? 'bg-amber-500/20 text-amber-400' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>分组</button>
        </div>
      </div>

      <ScrollStrip expandable>
        <button onClick={() => setSelectedGroup('ALL')} className={`shrink-0 ${UI.pill(selectedGroup === 'ALL')}`}>全部 ({merged.length})</button>
        <button onClick={() => setSelectedGroup('FAV')} className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium ${selectedGroup === 'FAV' ? 'bg-amber-500 text-slate-950' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>★ 收藏 ({favorites.length})</button>
        {groups.map((g) => (!g.hidden || manageGroups) && (
          <div key={g.name} className="inline-flex shrink-0 items-center gap-1">
            <button onClick={() => setSelectedGroup(g.name)} className={`${UI.pill(selectedGroup === g.name)} ${g.hidden ? 'opacity-45' : ''}`}>{g.name} ({g.count})</button>
            {manageGroups && <button onClick={() => toggleGroupHidden(g.name)} className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]">{g.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>}
          </div>
        ))}
      </ScrollStrip>

      <div className={isSplitPane ? 'grid grid-cols-[1fr_290px] gap-3 lg:grid-cols-[1fr_360px]' : 'block'}>
        <div className="glass-panel overflow-hidden rounded-3xl p-1.5 sm:p-2">
          {filtered.length === 0 ? (
            <div className="space-y-3 py-14 text-center text-xs text-[var(--text-muted)]"><p>当前筛选条件下暂无频道</p><button onClick={() => setActiveTab('sources')} className={UI.btnPrimary}>前往订阅中心获取仓库新源</button></div>
          ) : liveViewMode === 'grid' ? (
            <VirtualList items={gridRows} itemHeight={86} className={`${listHeightClass} pr-0.5`} renderItem={(row, rIdx) => (
              <div key={row[0].key} className="grid h-[80px] grid-cols-2 gap-2 pb-2">
                {row.map((ch, cIdx) => {
                  const isSel = previewChannel?.key === ch.key || activeChannelKey === ch.key;
                  return (
                    <div key={ch.key} tabIndex={0} data-dpad-item data-dpad-default={rIdx === 0 && cIdx === 0 ? '' : undefined} onClick={() => handleRowActivate(ch)} onDoubleClick={() => playChannel(ch)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playChannel(ch); } }} className={`flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2 transition ${isSel ? 'border-blue-500/60 bg-blue-600/15' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-blue-500/30'}`}>
                      <div className="flex min-w-0 items-center gap-2.5 pr-1"><ChannelLogo name={ch.displayName} logos={ch.logoCandidates} /><div className="min-w-0"><div className="truncate text-xs font-bold">{ch.displayName}</div><div className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">{getCurrentProgram(ch.primary)?.title ?? `${ch.routes.length}路 · ${ch.group}`}</div></div></div>
                      <button tabIndex={tvMode ? -1 : 0} onClick={(e) => { e.stopPropagation(); playChannel(ch); }} className="shrink-0 rounded-xl bg-blue-600 p-2 text-white hover:bg-blue-500"><Play className="h-3.5 w-3.5" fill="currentColor" /></button>
                    </div>
                  );
                })}
              </div>
            )} />
          ) : (
            <VirtualList items={filtered} itemHeight={58} activeIndex={activeIdx} className={`${listHeightClass} pr-0.5`} renderItem={(ch, idx) => {
              const [prog, isPlayingThis] = [getCurrentProgram(ch.primary), activeChannelKey === ch.key];
              const isSel = previewChannel?.key === ch.key || isPlayingThis;
              const dot = ch.primary.health === 'healthy' ? 'bg-emerald-400' : ch.primary.health === 'degraded' ? 'bg-amber-400' : ch.primary.health === 'offline' ? 'bg-red-400' : 'bg-slate-500';
              return (
                <div key={ch.key} tabIndex={0} data-dpad-item data-dpad-default={idx === 0 ? '' : undefined} onClick={() => handleRowActivate(ch)} onDoubleClick={() => playChannel(ch)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playChannel(ch); } }} className={`flex h-[54px] cursor-pointer items-center justify-between gap-2 rounded-2xl px-2.5 transition sm:px-3 ${isSel ? 'bg-blue-600/15 ring-1 ring-blue-500/50' : 'hover:bg-[var(--bg-hover)]'}`}>
                  <div className="flex min-w-0 items-center gap-2">
                    {playerSettings.showChannelNumbers && <span className="w-6 shrink-0 text-right text-[11px] text-[var(--text-muted)] tabular-nums">{idx + 1}</span>}
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                    <ChannelLogo name={ch.displayName} logos={ch.logoCandidates} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold sm:text-sm">{ch.displayName}</span>
                        {isMergedAudioChannel(ch) ? <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400">伴音</span> : ch.primary.quality && <span className="shrink-0 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-400">{ch.primary.quality}</span>}
                        {isPlayingThis && <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-400">播放中</span>}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-secondary)]">{prog ? `${formatTimeHM(prog.start)} ${prog.title}` : `${ch.group} · ${ch.primary.sourceName}`}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ch.routes.length > 1 && <button tabIndex={tvMode ? -1 : 0} onClick={(e) => { e.stopPropagation(); if (isSplitPane) setSelectedKey(ch.key); else setSheetChannel(ch); }} className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold text-cyan-400 hover:bg-cyan-500/20">{ch.routes.length}路</button>}
                    <button tabIndex={tvMode ? -1 : 0} onClick={(e) => { e.stopPropagation(); toggleFavorite(ch.key); }} className={`rounded-lg p-1.5 ${ch.isFavorite ? 'text-amber-400' : 'text-[var(--text-muted)] hover:text-amber-300'}`}><Star className="h-3.5 w-3.5" fill={ch.isFavorite ? 'currentColor' : 'none'} /></button>
                    {isSplitPane && <button tabIndex={tvMode ? -1 : 0} onClick={(e) => { e.stopPropagation(); playChannel(ch); }} className="rounded-xl bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500">全屏</button>}
                  </div>
                </div>
              );
            }} />
          )}
        </div>

        {isSplitPane && previewChannel && (
          <div className={`glass-panel flex flex-col gap-2.5 overflow-y-auto rounded-3xl p-3.5 ${listHeightClass}`}>
            <div className="relative aspect-video shrink-0 overflow-hidden rounded-2xl bg-black">
              {canPreviewVideo && previewRoute ? <VideoSurface url={previewRoute.url} userAgent={previewRoute.userAgent || globalHeaders.userAgent || undefined} referrer={previewRoute.referrer} udpxyBase={playerSettings.udpxyBase} onStatusChange={(st) => { if (st === 'error' && previewChannel.routes.length > 1) setPrevState((s) => ({ key: previewChannel.key, idx: ((s.key === previewChannel.key ? s.idx : 0) + 1) % previewChannel.routes.length })); }} muted playing className="h-full w-full" /> : <div className="flex h-full items-center justify-center px-3 text-center text-xs text-slate-400">{activePlayUrl ? '正在播放中，点击下方全屏观看' : '实时画面预览已关闭'}</div>}
              <button onClick={() => playChannel(previewChannel)} className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg hover:bg-blue-500"><Play className="h-3.5 w-3.5" fill="currentColor" /> 全屏起播</button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5"><ChannelLogo name={previewChannel.displayName} logos={previewChannel.logoCandidates} /><div className="min-w-0"><h3 className="truncate text-sm font-bold">{previewChannel.displayName}</h3><p className="text-[11px] text-[var(--text-muted)]">{previewChannel.group} · 聚合 {previewChannel.routes.length} 条源 (上限 20 路)</p></div></div>
              {previewChannel.routes.length > 1 && <button onClick={() => playChannel(previewChannel, previewChannel.routes[1])} className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-400 hover:bg-cyan-500/25"><RefreshCw className="h-3 w-3" /> 备源起播</button>}
            </div>
            {(previewChannel.routes.length > 1 || Boolean(findOfficialChannel(previewChannel.displayName))) && renderRouteButtons(previewChannel)}
            <div className="flex-1 border-t border-[var(--border-subtle)] pt-2">
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">节目单与时移回看</div>
              <div className="space-y-1">
                {detailSchedule.length === 0 ? <p className="py-3 text-center text-[11px] text-[var(--text-muted)]">暂无关联 EPG 节目单</p> : detailSchedule.map((p) => {
                  const [isLive, canCatchup] = [p.start <= nowTs && p.end > nowTs, Boolean(previewChannel.primary.catchup && p.end < nowTs)];
                  return (
                    <button key={p.id} onClick={() => (canCatchup ? playChannel(previewChannel, previewChannel.primary, p) : playChannel(previewChannel))} className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs ${isLive ? 'bg-blue-600/15 font-semibold text-blue-400' : 'hover:bg-[var(--bg-hover)]'}`}>
                      <span className="truncate">{formatTimeHM(p.start)} {p.title}</span>
                      {canCatchup && <span className="ml-2 inline-flex shrink-0 items-center gap-0.5 text-[10px] text-amber-400"><History className="h-3 w-3" /> 回看</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <Modal open={Boolean(sheetChannel)} onClose={() => setSheetChannel(null)} title={sheetChannel ? <><ChannelLogo name={sheetChannel.displayName} logos={sheetChannel.logoCandidates} size="sm" /><span>{sheetChannel.displayName} · {sheetChannel.routes.length} 条线路</span></> : ''} maxWidth="max-w-lg">
        {sheetChannel && (
          <div className="space-y-3">
            <div className="text-xs text-[var(--text-secondary)]">点击任意线路立即切换播放（单频道最高保留 20 条优选线路）：</div>
            {renderRouteButtons(sheetChannel)}
            <div className="border-t border-[var(--border-subtle)] pt-2.5">
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">今日节目单与回看</div>
              <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                {detailSchedule.length === 0 ? <p className="py-3 text-center text-xs text-[var(--text-muted)]">暂无节目单数据</p> : detailSchedule.map((p) => {
                  const canCatchup = Boolean(sheetChannel.primary.catchup && p.end < nowTs);
                  return (
                    <button key={p.id} onClick={() => { playChannel(sheetChannel, sheetChannel.primary, canCatchup ? p : undefined); setSheetChannel(null); }} className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]">
                      <span className="truncate">{formatTimeHM(p.start)} {p.title}</span>
                      {canCatchup && <span className="ml-2 shrink-0 text-[10px] text-amber-400">回看</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
